import type { ClientSession } from "mongoose";
import type mongoose from "mongoose";
import {
  DocumentCommentModel,
  type DocumentCommentRecord,
} from "./document-comment.model.js";
import {
  DocumentMediaModel,
  type DocumentMediaRecord,
} from "./document-media.model.js";
import {
  DocumentVersionModel,
  type DocumentVersionRecord,
} from "./document-version.model.js";
import {
  DocumentModel,
  type DocVisibility,
  type DocumentRecord,
} from "./document.model.js";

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
  linkedTaskIds: string[];
  lastEditedById: string;
  versionNumber: number;
  visibility: DocVisibility;
  isPinned: boolean;
  isPublished: boolean;
  isArchived: boolean;
}

export interface ListDocumentsFilter {
  spaceId?: string;
  parentDocId?: string | null;
  isPinned?: boolean;
  isPublished?: boolean;
  isArchived?: boolean;
  sharedWithMe?: boolean;
  search?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class DocumentRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    visibleSpaceIds: readonly string[],
    filter?: ListDocumentsFilter,
    session?: ClientSession
  ): Promise<DocumentRecord[]> {
    const spaceConstraint = filter?.spaceId
      ? filter.spaceId
      : { $in: [...visibleSpaceIds, null] };

    const andClauses: Record<string, unknown>[] = [
      { workspaceId },
      { spaceId: spaceConstraint },
    ];

    if (filter?.isArchived !== undefined) {
      andClauses.push({ isArchived: filter.isArchived });
    } else {
      andClauses.push({ isArchived: { $ne: true } });
    }

    if (!canManageWorkspace) {
      andClauses.push({
        $or: [
          { visibility: { $ne: "PRIVATE" } },
          { authorId: userId },
          { collaboratorIds: userId },
        ],
      });
    }

    if (filter?.sharedWithMe) {
      andClauses.push({
        collaboratorIds: userId,
        authorId: { $ne: userId },
      });
    }

    if (filter?.parentDocId !== undefined) {
      andClauses.push({ parentDocId: filter.parentDocId });
    }
    if (filter?.isPinned !== undefined) {
      andClauses.push({ isPinned: filter.isPinned });
    }
    if (filter?.isPublished !== undefined) {
      andClauses.push({ isPublished: filter.isPublished });
    }
    if (filter?.search) {
      const regex = new RegExp(escapeRegex(filter.search), "i");
      andClauses.push({
        $or: [{ title: regex }, { excerpt: regex }, { tags: regex }],
      });
    }

    const query = DocumentModel.find({ $and: andClauses }).sort({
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
    update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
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

  // ---- Versions ----

  async listVersions(
    workspaceId: string,
    docId: string
  ): Promise<DocumentVersionRecord[]> {
    return DocumentVersionModel.find({ workspaceId, docId })
      .sort({ versionNumber: -1 })
      .limit(50)
      .exec();
  }

  async getLatestVersion(
    workspaceId: string,
    docId: string,
    session?: ClientSession
  ): Promise<DocumentVersionRecord | null> {
    const query = DocumentVersionModel.findOne({ workspaceId, docId }).sort({
      versionNumber: -1,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findVersionById(
    workspaceId: string,
    docId: string,
    versionId: string
  ): Promise<DocumentVersionRecord | null> {
    return DocumentVersionModel.findOne({
      _id: versionId,
      workspaceId,
      docId,
    }).exec();
  }

  async createVersion(
    input: {
      workspaceId: string;
      docId: string;
      versionNumber: number;
      title: string;
      content: string;
      excerpt: string;
      editorId: string;
      changeSummary: string;
    },
    session?: ClientSession
  ): Promise<DocumentVersionRecord> {
    const [created] = await DocumentVersionModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  // ---- Comments ----

  async listComments(
    workspaceId: string,
    docId: string
  ): Promise<DocumentCommentRecord[]> {
    return DocumentCommentModel.find({ workspaceId, docId })
      .sort({ createdAt: 1 })
      .exec();
  }

  async findCommentById(
    workspaceId: string,
    docId: string,
    commentId: string
  ): Promise<DocumentCommentRecord | null> {
    return DocumentCommentModel.findOne({
      _id: commentId,
      workspaceId,
      docId,
    }).exec();
  }

  async createComment(input: {
    workspaceId: string;
    docId: string;
    authorId: string;
    body: string;
    quote?: string;
    mentions: string[];
  }): Promise<DocumentCommentRecord> {
    const [created] = await DocumentCommentModel.create([input]);
    return created;
  }

  async updateComment(
    workspaceId: string,
    docId: string,
    commentId: string,
    update: { $set: Record<string, unknown> }
  ): Promise<DocumentCommentRecord | null> {
    return DocumentCommentModel.findOneAndUpdate(
      { _id: commentId, workspaceId, docId },
      update,
      { new: true, runValidators: true }
    ).exec();
  }

  async deleteComment(
    workspaceId: string,
    docId: string,
    commentId: string
  ): Promise<DocumentCommentRecord | null> {
    return DocumentCommentModel.findOneAndDelete({
      _id: commentId,
      workspaceId,
      docId,
    }).exec();
  }

  // ---- Media ----

  async createMedia(input: {
    _id?: mongoose.Types.ObjectId;
    workspaceId: string;
    docId: string;
    uploaderId: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    storageProvider: "LOCAL" | "CLOUDINARY";
    url: string;
  }): Promise<DocumentMediaRecord> {
    const [created] = await DocumentMediaModel.create([input]);
    return created;
  }

  async findMediaById(
    workspaceId: string,
    docId: string,
    mediaId: string
  ): Promise<DocumentMediaRecord | null> {
    return DocumentMediaModel.findOne({
      _id: mediaId,
      workspaceId,
      docId,
    }).exec();
  }

  async findMediaByDoc(
    workspaceId: string,
    docId: string,
    session?: ClientSession
  ): Promise<DocumentMediaRecord[]> {
    const query = DocumentMediaModel.find({ workspaceId, docId });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteDocDependents(
    workspaceId: string,
    docId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      DocumentVersionModel.deleteMany({ workspaceId, docId }, opts).exec(),
      DocumentCommentModel.deleteMany({ workspaceId, docId }, opts).exec(),
      DocumentMediaModel.deleteMany({ workspaceId, docId }, opts).exec(),
    ]);
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      DocumentModel.deleteMany({ workspaceId }, opts).exec(),
      DocumentVersionModel.deleteMany({ workspaceId }, opts).exec(),
      DocumentCommentModel.deleteMany({ workspaceId }, opts).exec(),
      DocumentMediaModel.deleteMany({ workspaceId }, opts).exec(),
    ]);
  }
}

export const documentRepository = new DocumentRepository();
