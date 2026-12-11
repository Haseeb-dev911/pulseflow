import type { ClientSession } from "mongoose";
import { DocumentModel, type DocumentRecord } from "./document.model.js";

export interface CreateDocumentRepoInput {
  workspaceId: string;
  spaceId: string | null;
  parentDocId: string | null;
  title: string;
  excerpt: string;
  content: string;
  icon: string;
  tags: string[];
  authorId: string;
  collaboratorIds: string[];
  isPinned: boolean;
  isPublished: boolean;
}

export interface ListDocumentsFilter {
  spaceId?: string;
  parentDocId?: string | null;
  isPinned?: boolean;
  isPublished?: boolean;
  search?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class DocumentRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    visibleSpaceIds: readonly string[],
    filter?: ListDocumentsFilter,
    session?: ClientSession
  ): Promise<DocumentRecord[]> {
    const spaceConstraint = filter?.spaceId
      ? filter.spaceId
      : { $in: [...visibleSpaceIds, null] };

    const mongoFilter: Record<string, unknown> = {
      workspaceId,
      spaceId: spaceConstraint,
    };

    if (filter?.parentDocId !== undefined) {
      mongoFilter.parentDocId = filter.parentDocId;
    }
    if (filter?.isPinned !== undefined) {
      mongoFilter.isPinned = filter.isPinned;
    }
    if (filter?.isPublished !== undefined) {
      mongoFilter.isPublished = filter.isPublished;
    }
    if (filter?.search) {
      const regex = new RegExp(escapeRegex(filter.search), "i");
      mongoFilter.$or = [{ title: regex }, { excerpt: regex }, { tags: regex }];
    }

    const query = DocumentModel.find(mongoFilter).sort({
      isPinned: -1,
      updatedAt: -1,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    docId: string,
    session?: ClientSession
  ): Promise<DocumentRecord | null> {
    const query = DocumentModel.findOne({ _id: docId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateDocumentRepoInput,
    session?: ClientSession
  ): Promise<DocumentRecord> {
    const [created] = await DocumentModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    docId: string,
    update: { $set?: Record<string, unknown> },
    session?: ClientSession
  ): Promise<DocumentRecord | null> {
    const query = DocumentModel.findOneAndUpdate(
      { _id: docId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async reparentChildren(
    workspaceId: string,
    oldParentDocId: string,
    newParentDocId: string | null,
    session?: ClientSession
  ): Promise<void> {
    const query = DocumentModel.updateMany(
      { workspaceId, parentDocId: oldParentDocId },
      { $set: { parentDocId: newParentDocId } }
    );
    if (session) query.session(session);
    await query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    docId: string,
    session?: ClientSession
  ): Promise<DocumentRecord | null> {
    const query = DocumentModel.findOneAndDelete({ _id: docId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = DocumentModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const documentRepository = new DocumentRepository();
