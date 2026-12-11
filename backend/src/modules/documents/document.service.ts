import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import {
  toDocumentDto,
  type DocumentDto,
  type DocumentRecord,
} from "./document.model.js";
import { documentRepository } from "./document.repository.js";
import type {
  CreateDocumentDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
} from "./document.validation.js";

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
      visibleSpaceIds,
      {
        spaceId: query.spaceId,
        parentDocId:
          query.parentDocId === "null" ? null : query.parentDocId,
        isPinned: query.isPinned,
        isPublished: query.isPublished,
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
    const doc = await documentRepository.findByIdInWorkspace(
      workspaceId,
      docId
    );
    if (!doc) {
      throw AppError.notFound("Document not found.");
    }

    await this.assertDocAccessible(
      workspaceId,
      doc,
      userId,
      canManageWorkspace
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

    const tags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))
    );

    const created = await documentRepository.create({
      workspaceId,
      spaceId: resolvedSpaceId,
      parentDocId: resolvedParentDocId,
      title: input.title,
      excerpt: input.excerpt ?? "",
      content: input.content ?? "",
      icon: input.icon ?? "FileText",
      tags,
      authorId: actorId,
      collaboratorIds,
      isPinned: input.isPinned ?? false,
      isPublished: input.isPublished ?? true,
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

    return toDocumentDto(created);
  }

  async updateDocument(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string,
    input: UpdateDocumentDto
  ): Promise<DocumentDto> {
    const existing = await documentRepository.findByIdInWorkspace(
      workspaceId,
      docId
    );
    if (!existing) {
      throw AppError.notFound("Document not found.");
    }

    await this.assertDocAccessible(
      workspaceId,
      existing,
      actorId,
      canManageWorkspace
    );

    const setFields: Record<string, unknown> = {};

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
      setFields.collaboratorIds = await this.validateActiveCollaborators(
        workspaceId,
        input.collaboratorIds
      );
    }

    if (input.title !== undefined) setFields.title = input.title;
    if (input.excerpt !== undefined) setFields.excerpt = input.excerpt;
    if (input.content !== undefined) setFields.content = input.content;
    if (input.icon !== undefined) setFields.icon = input.icon;
    if (input.tags !== undefined) {
      setFields.tags = Array.from(
        new Set(input.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (input.isPinned !== undefined) setFields.isPinned = input.isPinned;
    if (input.isPublished !== undefined) setFields.isPublished = input.isPublished;

    const updated = await documentRepository.updateByIdInWorkspace(
      workspaceId,
      docId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Document not found.");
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

    return toDocumentDto(updated);
  }

  async deleteDocument(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    docId: string
  ): Promise<void> {
    const existing = await documentRepository.findByIdInWorkspace(
      workspaceId,
      docId
    );
    if (!existing) {
      throw AppError.notFound("Document not found.");
    }

    await this.assertDocAccessible(
      workspaceId,
      existing,
      actorId,
      canManageWorkspace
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

    await invalidateWorkspaceCache(workspaceId);
  }
}

export const documentService = new DocumentService();
