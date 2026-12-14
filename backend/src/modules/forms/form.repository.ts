import mongoose, { type ClientSession } from "mongoose";
import {
  FormSubmissionModel,
  type FormSubmissionDocument,
  type FormSubmissionSource,
  type IFormSubmissionAnswer,
} from "./form-submission.model.js";
import {
  FormUploadModel,
  type FormUploadDocument,
} from "./form-upload.model.js";
import { FormModel, type FormDocument, type IFormField } from "./form.model.js";

export interface CreateFormRepoInput {
  workspaceId: string;
  spaceId: string;
  targetListId: string;
  title: string;
  description: string;
  publicSlug: string;
  isActive: boolean;
  isPublished: boolean;
  isArchived: boolean;
  autoCreateTask: boolean;
  confirmationMessage: string;
  accentColor: string;
  fields: IFormField[];
  createdById: string;
}

export interface CreateFormSubmissionRepoInput {
  workspaceId: string;
  formId: string;
  submittedById: string | null;
  submitterName?: string;
  submitterEmail?: string;
  source: FormSubmissionSource;
  answers: IFormSubmissionAnswer[];
  createdTaskId: string | null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class FormRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    visibleSpaceIds: readonly string[],
    filter?: { spaceId?: string; isActive?: boolean; isArchived?: boolean },
    session?: ClientSession
  ): Promise<FormDocument[]> {
    if (visibleSpaceIds.length === 0) return [];
    const mongoFilter: Record<string, unknown> = {
      workspaceId,
      spaceId: filter?.spaceId ? filter.spaceId : { $in: visibleSpaceIds },
    };

    if (filter?.isActive !== undefined) {
      mongoFilter.isActive = filter.isActive;
    }
    if (filter?.isArchived !== undefined) {
      mongoFilter.isArchived = filter.isArchived;
    } else {
      mongoFilter.isArchived = { $ne: true };
    }

    const query = FormModel.find(mongoFilter).sort({ createdAt: -1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    formId: string,
    session?: ClientSession
  ): Promise<FormDocument | null> {
    const query = FormModel.findOne({ _id: formId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findPublicBySlugOrId(slugOrId: string): Promise<FormDocument | null> {
    const clean = slugOrId.trim().toLowerCase();
    const orConditions: Record<string, unknown>[] = [{ publicSlug: clean }];
    if (mongoose.Types.ObjectId.isValid(slugOrId)) {
      orConditions.push({ _id: slugOrId });
    }
    return FormModel.findOne({
      $or: orConditions,
      isPublished: true,
      isActive: true,
      isArchived: { $ne: true },
    }).exec();
  }

  async existsSlug(slug: string, excludeFormId?: string): Promise<boolean> {
    const filter: Record<string, unknown> = { publicSlug: slug };
    if (excludeFormId) {
      filter._id = { $ne: excludeFormId };
    }
    const found = await FormModel.exists(filter);
    return Boolean(found);
  }

  async create(
    input: CreateFormRepoInput,
    session?: ClientSession
  ): Promise<FormDocument> {
    const [created] = await FormModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    formId: string,
    update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
    session?: ClientSession
  ): Promise<FormDocument | null> {
    const query = FormModel.findOneAndUpdate(
      { _id: formId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    formId: string,
    session?: ClientSession
  ): Promise<FormDocument | null> {
    const query = FormModel.findOneAndDelete({ _id: formId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async createSubmission(
    input: CreateFormSubmissionRepoInput,
    session?: ClientSession
  ): Promise<FormSubmissionDocument> {
    const [created] = await FormSubmissionModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async findSubmissionById(
    workspaceId: string,
    formId: string,
    submissionId: string,
    session?: ClientSession
  ): Promise<FormSubmissionDocument | null> {
    const query = FormSubmissionModel.findOne({
      _id: submissionId,
      workspaceId,
      formId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async setSubmissionCreatedTaskId(
    workspaceId: string,
    submissionId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<FormSubmissionDocument | null> {
    const query = FormSubmissionModel.findOneAndUpdate(
      { _id: submissionId, workspaceId, createdTaskId: null },
      { $set: { createdTaskId: taskId } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async listSubmissionsPaginated(
    workspaceId: string,
    formId: string,
    pagination: { skip: number; limit: number },
    filterOpts?: { search?: string; hasTask?: boolean }
  ): Promise<{ items: FormSubmissionDocument[]; total: number }> {
    const filter: Record<string, unknown> = { workspaceId, formId };
    if (filterOpts?.hasTask === true) {
      filter.createdTaskId = { $ne: null };
    } else if (filterOpts?.hasTask === false) {
      filter.createdTaskId = null;
    }
    if (filterOpts?.search) {
      const regex = new RegExp(escapeRegex(filterOpts.search), "i");
      filter.$or = [
        { submitterName: regex },
        { submitterEmail: regex },
        { "answers.value": regex },
      ];
    }

    const [items, total] = await Promise.all([
      FormSubmissionModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      FormSubmissionModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }

  async listAllSubmissionsForExport(
    workspaceId: string,
    formId: string
  ): Promise<FormSubmissionDocument[]> {
    return FormSubmissionModel.find({ workspaceId, formId })
      .sort({ createdAt: -1 })
      .limit(2000)
      .exec();
  }

  async createUpload(input: {
    _id?: mongoose.Types.ObjectId;
    workspaceId: string;
    formId: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    storageProvider: "LOCAL" | "CLOUDINARY";
    url: string;
    uploadedById: string | null;
  }): Promise<FormUploadDocument> {
    const [created] = await FormUploadModel.create([input]);
    return created;
  }

  async findUploadById(
    workspaceId: string,
    formId: string,
    uploadId: string
  ): Promise<FormUploadDocument | null> {
    return FormUploadModel.findOne({
      _id: uploadId,
      workspaceId,
      formId,
    }).exec();
  }

  async findUploadsByForm(
    workspaceId: string,
    formId: string
  ): Promise<FormUploadDocument[]> {
    return FormUploadModel.find({ workspaceId, formId }).exec();
  }

  async deleteSubmissionsByFormId(
    workspaceId: string,
    formId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      FormSubmissionModel.deleteMany({ workspaceId, formId }, opts).exec(),
      FormUploadModel.deleteMany({ workspaceId, formId }, opts).exec(),
    ]);
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      FormSubmissionModel.deleteMany({ workspaceId }, opts).exec(),
      FormUploadModel.deleteMany({ workspaceId }, opts).exec(),
      FormModel.deleteMany({ workspaceId }, opts).exec(),
    ]);
  }
}

export const formRepository = new FormRepository();
