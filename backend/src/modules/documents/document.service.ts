import path from "node:path";
import mongoose from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import {
  docRoomChannel,
  emitToWorkspace,
  getSocketServer,
} from "../../infrastructure/socket/socket.server.js";
import { getStorageProvider } from "../../infrastructure/storage/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { TaskModel } from "../tasks/task.model.js";
import {
  toDocumentCommentDto,
  type DocumentCommentDto,
} from "./document-comment.model.js";
import {
  toDocumentMediaDto,
  type DocumentMediaDto,
  type DocumentMediaRecord,
} from "./document-media.model.js";
import {
  toDocumentVersionDto,
  type DocumentVersionDto,
} from "./document-version.model.js";
import {
  toDocumentDto,
  type DocumentDto,
  type DocumentRecord,
} from "./document.model.js";
import { documentRepository } from "./document.repository.js";
import type {
  CreateDocumentCommentDto,
  CreateDocumentDto,
  ListDocumentsQueryDto,
  UpdateDocumentCommentDto,
  UpdateDocumentDto,
} from "./document.validation.js";

const DOC_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const VERSION_SNAPSHOT_INTERVAL_MS = 90 * 1000;

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "image");
  const cleaned = base.replace(/[\r\n\0/\\"]+/g, "_").trim();
  return (cleaned || "image").slice(0, 255);
}

function deriveExcerpt(explicit: string | undefined, content: string): string {
  if (explicit !== undefined && explicit.trim().length > 0) {
    return explicit.trim().slice(0, 400);
  }
  const stripped = content
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_`>[\]()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.slice(0, 240);
}

export class DocumentService {
  private async validateActiveCollaborators(
    workspaceId: string,
    collaboratorIds: readonly string[]
  ): Promise<string[]> {
    const uniqueIds = Array.from(new Set(collaboratorIds));
    if (uniqueIds.length === 0) return [];

    const activeCount = await membershipRepository.countActiveByUserIds(
      workspaceId,
      uniqueIds
    );
    if (activeCount !== uniqueIds.length) {
      throw AppError.badRequest(
        "All collaborators must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
    return uniqueIds;
  }

  private async validateLinkedTasks(
    workspaceId: string,
    taskIds: readonly string[]
  ): Promise<string[]> {
    const uniqueIds = Array.from(new Set(taskIds));
    if (uniqueIds.length === 0) return [];

    const count = await TaskModel.countDocuments({
      _id: { $in: uniqueIds },
      workspaceId,
    }).exec();
    if (count !== uniqueIds.length) {
      throw AppError.badRequest(
        "All linked tasks must belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
    return uniqueIds;
  }

  private async assertDocAccessible(
    workspaceId: string,
    doc: DocumentRecord,
    userId: string,
    canManageWorkspace: boolean
  ): Promise<void> {
    if (doc.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        doc.spaceId.toString(),
        userId,
        canManageWorkspace
      );
    }

    if (doc.visibility === "PRIVATE" && !canManageWorkspace) {
      const isAuthor = doc.authorId.toString() === userId;
      const isCollaborator = doc.collaboratorIds.some(
        (id) => id.toString() === userId
      );
      if (!isAuthor && !isCollaborator) {
        throw AppError.forbidden(
          "You do not have permission to access this private document."
        );
      }
    }
  }

  async assertCanAccessDocById(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    docId: string
  ): Promise<DocumentRecord> {
    const doc = await documentRepository.findByIdInWorkspace(
      workspaceId,
      docId
    );
    if (!doc) {
      throw AppError.notFound("Document not found.");
    }
    await this.assertDocAccessible(workspaceId, doc, userId, canManageWorkspace);
    return doc;
  }

  private emitDocRealtime(
    doc: DocumentDto,
    event: "doc:created" | "doc:updated" | "doc:deleted"
  ): void {
    const io = getSocketServer();
    if (!io) return;

    io.to(docRoomChannel(doc.id)).emit(event, { doc });
    if (doc.visibility !== "PRIVATE" && !doc.spaceId) {
      emitToWorkspace(doc.workspaceId, event, { doc });
      return;
    }

    // For space-scoped or private docs, notify only explicit participants/author
    const targets = new Set<string>([doc.authorId, ...doc.collaboratorIds]);
    for (const targetUserId of targets) {
      io.to(`user:${targetUserId}`).emit(event, { doc });
    }
  }

  private async validateParentDoc(
    workspaceId: string,
    parentDocId: string,
    userId: string,
    canManageWorkspace: boolean,
    currentDocId?: string
  ): Promise<DocumentRecord> {
    if (currentDocId && parentDocId === currentDocId) {
      throw AppError.badRequest("A document cannot be its own parent.");
    }

    const parent = await documentRepository.findByIdInWorkspace(
      workspaceId,
      parentDocId
    );
    if (!parent) {
      throw AppError.badRequest(
        "Referenced parentDocId does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    await this.assertDocAccessible(
      workspaceId,
      parent,
      userId,
      canManageWorkspace
    );

    if (currentDocId) {
      const visited = new Set<string>([currentDocId, parentDocId]);
      let cursor: DocumentRecord | null = parent;
      let depth = 0;
      while (cursor?.parentDocId && depth < 50) {
        const ancestorId = cursor.parentDocId.toString();
        if (visited.has(ancestorId)) {
          throw AppError.badRequest(
            "Parent document relationship cannot form a cycle."
          );
        }
        visited.add(ancestorId);
        cursor = await documentRepository.findByIdInWorkspace(
          workspaceId,
          ancestorId
        );
        depth += 1;
      }
    }

    return parent;
  }

  async listDocuments(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: ListDocumentsQueryDto
  ): Promise<DocumentDto[]> {
    let visibleSpaceIds: string[];

    if (query.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        query.spaceId,
        userId,
        canManageWorkspace
      );
      visibleSpaceIds = [query.spaceId];
    } else {
      visibleSpaceIds = await getVisibleSpaceIds(
        workspaceId,
        userId,
        canManageWorkspace
      );
    }

    const docs = await documentRepository.findVisibleInWorkspace(
      workspaceId,
      userId,
      canManageWorkspace,
      visibleSpaceIds,
      {
        spaceId: query.spaceId,
        parentDocId:
          query.parentDocId === "null" ? null : query.parentDocId,
        isPinned: query.isPinned,
        isPublished: query.isPublished,
        isArchived: query.isArchived,
        sharedWithMe: query.sharedWithMe,
        search: query.search,
      }
    );

    return docs.map((doc) => toDocumentDto(doc));
  }

  async getDocumentById(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    docId: string
  ): Promise<DocumentDto> {
    const doc = await this.assertCanAccessDocById(
      workspaceId,
      userId,
      canManageWorkspace,
      docId
    );
    return toDocumentDto(doc);
  }

  async createDocument(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateDocumentDto
  ): Promise<DocumentDto> {
    let resolvedSpaceId: string | null = input.spaceId ?? null;
    if (resolvedSpaceId) {
      await assertSpaceAccess(
        workspaceId,
        resolvedSpaceId,
        actorId,
        canManageWorkspace
      );
    }

    const resolvedParentDocId: string | null = input.parentDocId ?? null;
    if (resolvedParentDocId) {
      const parentDoc = await this.validateParentDoc(
        workspaceId,
        resolvedParentDocId,
        actorId,
        canManageWorkspace
      );
      if (!resolvedSpaceId && parentDoc.spaceId) {
        resolvedSpaceId = parentDoc.spaceId.toString();
      }
    }

    const collaboratorIds = await this.validateActiveCollaborators(
      workspaceId,
      Array.from(new Set([actorId, ...(input.collaboratorIds ?? [])]))
    );
    const linkedTaskIds = await this.validateLinkedTasks(
      workspaceId,
      input.linkedTaskIds ?? []
    );

    const tags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))
    );
    const content = input.content ?? "";
    const excerpt = deriveExcerpt(input.excerpt, content);

    const created = await documentRepository.create({
      workspaceId,
      spaceId: resolvedSpaceId,
      parentDocId: resolvedParentDocId,
      title: input.title,
      excerpt,
      content,
      icon: input.icon ?? "FileText",
      tags,
      authorId: actorId,
      collaboratorIds,
      linkedTaskIds,
      lastEditedById: actorId,
      versionNumber: 1,
      visibility: input.visibility ?? "WORKSPACE",
      isPinned: input.isPinned ?? false,
      isPublished: input.isPublished ?? true,
      isArchived: false,
    });

    await documentRepository.createVersion({
      workspaceId,
      docId: created._id.toString(),
      versionNumber: 1,
      title: created.title,
      content: created.content,
      excerpt: created.excerpt,
      editorId: actorId,
      changeSummary: "Initial version",
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DOC_CREATED",
      entityType: "DOC",
      entityId: created._id.toString(),
      summary: `Created document "${created.title}"`,
    });

    const dto = toDocumentDto(created);
    this.emitDocRealtime(dto, "doc:created");
    return dto;
  }

  async updateDocument(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    input: UpdateDocumentDto
  ): Promise<DocumentDto> {
    const existing = await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    const setFields: Record<string, unknown> = {
      lastEditedById: actorId,
    };

    if (input.spaceId !== undefined) {
      if (input.spaceId === null) {
        setFields.spaceId = null;
      } else {
        await assertSpaceAccess(
          workspaceId,
          input.spaceId,
          actorId,
          canManageWorkspace
        );
        setFields.spaceId = input.spaceId;
      }
    }

    if (input.parentDocId !== undefined) {
      if (input.parentDocId === null) {
        setFields.parentDocId = null;
      } else {
        await this.validateParentDoc(
          workspaceId,
          input.parentDocId,
          actorId,
          canManageWorkspace,
          docId
        );
        setFields.parentDocId = input.parentDocId;
      }
    }

    if (input.collaboratorIds !== undefined) {
      const merged = Array.from(
        new Set([existing.authorId.toString(), ...input.collaboratorIds])
      );
      setFields.collaboratorIds = await this.validateActiveCollaborators(
        workspaceId,
        merged
      );
    }

    if (input.linkedTaskIds !== undefined) {
      setFields.linkedTaskIds = await this.validateLinkedTasks(
        workspaceId,
        input.linkedTaskIds
      );
    }

    if (input.title !== undefined) setFields.title = input.title;
    if (input.content !== undefined) {
      setFields.content = input.content;
      if (input.excerpt === undefined) {
        setFields.excerpt = deriveExcerpt(undefined, input.content);
      }
    }
    if (input.excerpt !== undefined) setFields.excerpt = input.excerpt;
    if (input.icon !== undefined) setFields.icon = input.icon;
    if (input.tags !== undefined) {
      setFields.tags = Array.from(
        new Set(input.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (input.visibility !== undefined) setFields.visibility = input.visibility;
    if (input.isPinned !== undefined) setFields.isPinned = input.isPinned;
    if (input.isPublished !== undefined) setFields.isPublished = input.isPublished;
    if (input.isArchived !== undefined) setFields.isArchived = input.isArchived;

    const bodyChanged =
      (input.content !== undefined && input.content !== existing.content) ||
      (input.title !== undefined && input.title !== existing.title);

    let shouldCreateSnapshot = Boolean(input.saveVersion);
    if (!shouldCreateSnapshot && bodyChanged) {
      const latestVersion = await documentRepository.getLatestVersion(
        workspaceId,
        docId
      );
      if (
        !latestVersion ||
        Date.now() - latestVersion.createdAt.getTime() >=
          VERSION_SNAPSHOT_INTERVAL_MS
      ) {
        shouldCreateSnapshot = true;
      }
    }

    const updated = await documentRepository.updateByIdInWorkspace(
      workspaceId,
      docId,
      {
        $set: setFields,
        ...(shouldCreateSnapshot ? { $inc: { versionNumber: 1 } } : {}),
      }
    );
    if (!updated) {
      throw AppError.notFound("Document not found.");
    }

    if (shouldCreateSnapshot) {
      await documentRepository.createVersion({
        workspaceId,
        docId,
        versionNumber: updated.versionNumber,
        title: updated.title,
        content: updated.content,
        excerpt: updated.excerpt,
        editorId: actorId,
        changeSummary:
          input.changeSummary ??
          (input.saveVersion ? "Saved checkpoint" : "Autosave checkpoint"),
      });
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DOC_UPDATED",
      entityType: "DOC",
      entityId: updated._id.toString(),
      summary: `Updated document "${updated.title}"`,
    });

    const dto = toDocumentDto(updated);
    this.emitDocRealtime(dto, "doc:updated");
    return dto;
  }

  async deleteDocument(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string
  ): Promise<void> {
    const existing = await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    const mediaItems = await documentRepository.findMediaByDoc(
      workspaceId,
      docId
    );

    await withTransaction(async (session) => {
      const deleted = await documentRepository.deleteByIdInWorkspace(
        workspaceId,
        docId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Document not found.");
      }

      await documentRepository.reparentChildren(
        workspaceId,
        docId,
        existing.parentDocId ? existing.parentDocId.toString() : null,
        session
      );

      await documentRepository.deleteDocDependents(workspaceId, docId, session);

      await recordActivity({
        workspaceId,
        actorId,
        action: "DOC_DELETED",
        entityType: "DOC",
        entityId: deleted._id.toString(),
        summary: `Deleted document "${deleted.title}"`,
        session,
      });
    });

    // Best-effort cleanup of stored media files outside DB transaction
    const storage = getStorageProvider();
    await Promise.allSettled(
      mediaItems.map((m) => storage.delete(m.storageKey))
    );

    await invalidateWorkspaceCache(workspaceId);
    this.emitDocRealtime(toDocumentDto(existing), "doc:deleted");
  }

  // ---- Versions ----

  async listVersions(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    docId: string
  ): Promise<DocumentVersionDto[]> {
    await this.assertCanAccessDocById(
      workspaceId,
      userId,
      canManageWorkspace,
      docId
    );
    const versions = await documentRepository.listVersions(workspaceId, docId);
    return versions.map((v) => toDocumentVersionDto(v));
  }

  async restoreVersion(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    versionId: string
  ): Promise<DocumentDto> {
    await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    const version = await documentRepository.findVersionById(
      workspaceId,
      docId,
      versionId
    );
    if (!version) {
      throw AppError.notFound("Document version not found.");
    }

    const updated = await documentRepository.updateByIdInWorkspace(
      workspaceId,
      docId,
      {
        $set: {
          title: version.title,
          content: version.content,
          excerpt: version.excerpt,
          lastEditedById: actorId,
        },
        $inc: { versionNumber: 1 },
      }
    );
    if (!updated) {
      throw AppError.notFound("Document not found.");
    }

    await documentRepository.createVersion({
      workspaceId,
      docId,
      versionNumber: updated.versionNumber,
      title: updated.title,
      content: updated.content,
      excerpt: updated.excerpt,
      editorId: actorId,
      changeSummary: `Restored from v${version.versionNumber}`,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DOC_UPDATED",
      entityType: "DOC",
      entityId: docId,
      summary: `Restored "${updated.title}" to version v${version.versionNumber}`,
    });

    const dto = toDocumentDto(updated);
    this.emitDocRealtime(dto, "doc:updated");
    return dto;
  }

  // ---- Comments ----

  async listComments(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    docId: string
  ): Promise<DocumentCommentDto[]> {
    await this.assertCanAccessDocById(
      workspaceId,
      userId,
      canManageWorkspace,
      docId
    );
    const comments = await documentRepository.listComments(workspaceId, docId);
    return comments.map((c) => toDocumentCommentDto(c));
  }

  async createComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    input: CreateDocumentCommentDto
  ): Promise<DocumentCommentDto> {
    await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    const mentions = await this.validateActiveCollaborators(
      workspaceId,
      input.mentions ?? []
    );

    const created = await documentRepository.createComment({
      workspaceId,
      docId,
      authorId: actorId,
      body: input.body,
      quote: input.quote,
      mentions,
    });

    const dto = toDocumentCommentDto(created);
    const io = getSocketServer();
    if (io) {
      io.to(docRoomChannel(docId)).emit("doc:commented", {
        docId,
        comment: dto,
        action: "created",
      });
    }

    return dto;
  }

  async updateComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    commentId: string,
    input: UpdateDocumentCommentDto
  ): Promise<DocumentCommentDto> {
    await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    const existing = await documentRepository.findCommentById(
      workspaceId,
      docId,
      commentId
    );
    if (!existing) {
      throw AppError.notFound("Document comment not found.");
    }

    const isAuthor = existing.authorId.toString() === actorId;
    if (input.body !== undefined && !isAuthor && !canManageWorkspace) {
      throw AppError.forbidden("You can only edit your own comments.");
    }

    const setFields: Record<string, unknown> = {};
    if (input.body !== undefined) {
      setFields.body = input.body;
      setFields.isEdited = true;
    }
    if (input.resolved !== undefined) {
      setFields.resolved = input.resolved;
      setFields.resolvedById = input.resolved ? actorId : null;
    }

    const updated = await documentRepository.updateComment(
      workspaceId,
      docId,
      commentId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Document comment not found.");
    }

    const dto = toDocumentCommentDto(updated);
    const io = getSocketServer();
    if (io) {
      io.to(docRoomChannel(docId)).emit("doc:commented", {
        docId,
        comment: dto,
        action: "updated",
      });
    }
    return dto;
  }

  async deleteComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    commentId: string
  ): Promise<void> {
    await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    const existing = await documentRepository.findCommentById(
      workspaceId,
      docId,
      commentId
    );
    if (!existing) {
      throw AppError.notFound("Document comment not found.");
    }

    if (existing.authorId.toString() !== actorId && !canManageWorkspace) {
      throw AppError.forbidden("You can only delete your own comments.");
    }

    await documentRepository.deleteComment(workspaceId, docId, commentId);
    const io = getSocketServer();
    if (io) {
      io.to(docRoomChannel(docId)).emit("doc:commented", {
        docId,
        commentId,
        action: "deleted",
      });
    }
  }

  // ---- Media Upload (Cloudinary / StorageProvider) ----

  async uploadMedia(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    file: Express.Multer.File
  ): Promise<DocumentMediaDto> {
    await this.assertCanAccessDocById(
      workspaceId,
      actorId,
      canManageWorkspace,
      docId
    );

    if (!DOC_IMAGE_MIMES.has(file.mimetype)) {
      throw new AppError(
        "Only PNG, JPEG, and WebP images can be embedded in documents.",
        400,
        ErrorCode.UNSUPPORTED_MEDIA_TYPE
      );
    }

    const safeName = sanitizeFilename(file.originalname);
    const extension = path.extname(file.originalname).toLowerCase();
    const storage = getStorageProvider();

    const uploadResult = await storage.upload({
      workspaceId,
      buffer: file.buffer,
      mimeType: file.mimetype,
      extension,
    });

    const mediaId = new mongoose.Types.ObjectId();
    const url = `/api/v1/workspaces/${workspaceId}/documents/${docId}/media/${mediaId.toString()}`;

    const created = await documentRepository.createMedia({
      _id: mediaId,
      workspaceId,
      docId,
      uploaderId: actorId,
      name: safeName,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storageKey: uploadResult.storageKey,
      storageProvider: uploadResult.provider,
      url,
    });

    return toDocumentMediaDto(created);
  }

  async getMediaStream(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    docId: string,
    mediaId: string
  ): Promise<{ media: DocumentMediaRecord; stream: NodeJS.ReadableStream }> {
    await this.assertCanAccessDocById(
      workspaceId,
      userId,
      canManageWorkspace,
      docId
    );

    const media = await documentRepository.findMediaById(
      workspaceId,
      docId,
      mediaId
    );
    if (!media) {
      throw AppError.notFound("Document media not found.");
    }

    const stream = await getStorageProvider().getStream(media.storageKey);
    return { media, stream };
  }
}

export const documentService = new DocumentService();
