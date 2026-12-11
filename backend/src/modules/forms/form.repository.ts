import type { ClientSession } from "mongoose";
import {
  FormSubmissionModel,
  type FormSubmissionDocument,
  type IFormSubmissionAnswer,
} from "./form-submission.model.js";
import { FormModel, type FormDocument, type IFormField } from "./form.model.js";

export interface CreateFormRepoInput {
  workspaceId: string;
  spaceId: string;
  targetListId: string;
  title: string;
  description: string;
  isActive: boolean;
  fields: IFormField[];
  createdById: string;
}

export interface CreateFormSubmissionRepoInput {
  workspaceId: string;
  formId: string;
  submittedById: string | null;
  answers: IFormSubmissionAnswer[];
  createdTaskId: string | null;
}

export class FormRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    visibleSpaceIds: readonly string[],
    filter?: { spaceId?: string; isActive?: boolean },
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

  async listSubmissionsPaginated(
    workspaceId: string,
    formId: string,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: FormSubmissionDocument[]; total: number }> {
    const filter = { workspaceId, formId };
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

  async deleteSubmissionsByFormId(
    workspaceId: string,
    formId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = FormSubmissionModel.deleteMany({ workspaceId, formId });
    if (session) query.session(session);
    await query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    await Promise.all([
      FormSubmissionModel.deleteMany(
        { workspaceId },
        session ? { session } : undefined
      ).exec(),
      FormModel.deleteMany(
        { workspaceId },
        session ? { session } : undefined
      ).exec(),
    ]);
  }
}

export const formRepository = new FormRepository();
