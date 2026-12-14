import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import {
  emitToWorkspace,
  getSocketServer,
  whiteboardRoomChannel,
} from "../../infrastructure/socket/socket.server.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { DocumentModel } from "../documents/document.model.js";
import { GoalModel } from "../goals/goal.model.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { TaskModel } from "../tasks/task.model.js";
import {
  toWhiteboardCommentDto,
  type WhiteboardCommentDto,
} from "./whiteboard-comment.model.js";
import {
  toWhiteboardObjectDto,
  type WhiteboardObjectDto,
} from "./whiteboard-object.model.js";
import {
  toWhiteboardSnapshotDto,
  type WhiteboardSnapshotDto,
} from "./whiteboard-snapshot.model.js";
import {
  toWhiteboardDto,
  type WhiteboardDocument,
  type WhiteboardDto,
} from "./whiteboard.model.js";
import { whiteboardRepository } from "./whiteboard.repository.js";
import type {
  CreateWhiteboardCommentDto,
  CreateWhiteboardDto,
  CreateWhiteboardSnapshotDto,
  ListWhiteboardsQueryDto,
  SyncWhiteboardObjectsDto,
  UpdateWhiteboardCommentDto,
  UpdateWhiteboardDto,
} from "./whiteboard.validation.js";

export class WhiteboardService {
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

  private async validateEntityReferences(
    workspaceId: string,
    objects: SyncWhiteboardObjectsDto["upsertObjects"]
  ): Promise<void> {
    const taskIds = new Set<string>();
    const goalIds = new Set<string>();
    const docIds = new Set<string>();
    const userIds = new Set<string>();

    for (const obj of objects) {
      if (!obj.entityRef) continue;
      if (obj.entityRef.kind === "TASK") taskIds.add(obj.entityRef.entityId);
      if (obj.entityRef.kind === "GOAL") goalIds.add(obj.entityRef.entityId);
      if (obj.entityRef.kind === "DOC") docIds.add(obj.entityRef.entityId);
      if (obj.entityRef.kind === "USER") userIds.add(obj.entityRef.entityId);
    }

    if (taskIds.size > 0) {
      const count = await TaskModel.countDocuments({
        _id: { $in: Array.from(taskIds) },
        workspaceId,
      }).exec();
      if (count !== taskIds.size) {
        throw AppError.badRequest(
          "Referenced task does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }

    if (goalIds.size > 0) {
      const count = await GoalModel.countDocuments({
        _id: { $in: Array.from(goalIds) },
        workspaceId,
      }).exec();
      if (count !== goalIds.size) {
        throw AppError.badRequest(
          "Referenced goal does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }

    if (docIds.size > 0) {
      const count = await DocumentModel.countDocuments({
        _id: { $in: Array.from(docIds) },
        workspaceId,
      }).exec();
      if (count !== docIds.size) {
        throw AppError.badRequest(
          "Referenced document does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }

    if (userIds.size > 0) {
      await this.validateActiveCollaborators(workspaceId, Array.from(userIds));
    }
  }

  private async assertBoardAccessible(
    workspaceId: string,
    board: WhiteboardDocument,
    userId: string,
    canManageWorkspace: boolean
  ): Promise<void> {
    if (board.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        board.spaceId.toString(),
        userId,
        canManageWorkspace
      );
    }

    if (board.visibility === "PRIVATE" && !canManageWorkspace) {
      const isAuthor = board.authorId.toString() === userId;
      const isCollaborator = board.collaboratorIds.some(
        (id) => id.toString() === userId
      );
      if (!isAuthor && !isCollaborator) {
        throw AppError.forbidden(
          "You do not have permission to access this private whiteboard."
        );
      }
    }
  }

  async assertCanAccessBoardById(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    boardId: string
  ): Promise<WhiteboardDocument> {
    const board = await whiteboardRepository.findByIdInWorkspace(
      workspaceId,
      boardId
    );
    if (!board) {
      throw AppError.notFound("Whiteboard not found.");
    }
    await this.assertBoardAccessible(
      workspaceId,
      board,
      userId,
      canManageWorkspace
    );
    return board;
  }

  private emitBoardRealtime(
    board: WhiteboardDto,
    event: "whiteboard:created" | "whiteboard:updated" | "whiteboard:deleted"
  ): void {
    const io = getSocketServer();
    if (!io) return;

    io.to(whiteboardRoomChannel(board.id)).emit(event, { board });
    if (board.visibility !== "PRIVATE" && !board.spaceId) {
      emitToWorkspace(board.workspaceId, event, { board });
      return;
    }

    const targets = new Set<string>([board.authorId, ...board.collaboratorIds]);
    for (const uid of targets) {
      io.to(`user:${uid}`).emit(event, { board });
    }
  }

  async listWhiteboards(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: ListWhiteboardsQueryDto
  ): Promise<WhiteboardDto[]> {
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

    const boards = await whiteboardRepository.findVisibleInWorkspace(
      workspaceId,
      userId,
      canManageWorkspace,
      visibleSpaceIds,
      {
        spaceId: query.spaceId,
        isArchived: query.isArchived,
        search: query.search,
      }
    );

    return boards.map((b) => toWhiteboardDto(b));
  }

  async getWhiteboardWorkspaceState(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    boardId: string
  ): Promise<{
    whiteboard: WhiteboardDto;
    objects: WhiteboardObjectDto[];
    comments: WhiteboardCommentDto[];
  }> {
    const board = await this.assertCanAccessBoardById(
      workspaceId,
      userId,
      canManageWorkspace,
      boardId
    );
    const [objects, comments] = await Promise.all([
      whiteboardRepository.listObjects(workspaceId, boardId),
      whiteboardRepository.listComments(workspaceId, boardId),
    ]);

    return {
      whiteboard: toWhiteboardDto(board),
      objects: objects.map((o) => toWhiteboardObjectDto(o)),
      comments: comments.map((c) => toWhiteboardCommentDto(c)),
    };
  }

  async createWhiteboard(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateWhiteboardDto
  ): Promise<WhiteboardDto> {
    if (input.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        input.spaceId,
        actorId,
        canManageWorkspace
      );
    }

    const collaboratorIds = await this.validateActiveCollaborators(
      workspaceId,
      Array.from(new Set([actorId, ...(input.collaboratorIds ?? [])]))
    );

    const created = await whiteboardRepository.create({
      workspaceId,
      spaceId: input.spaceId ?? null,
      title: input.title,
      description: input.description ?? "",
      visibility: input.visibility ?? "WORKSPACE",
      background: input.background ?? "DOTS",
      authorId: actorId,
      collaboratorIds,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "WHITEBOARD_CREATED",
      entityType: "WHITEBOARD",
      entityId: created._id.toString(),
      summary: `Created whiteboard "${created.title}"`,
    });

    const dto = toWhiteboardDto(created);
    this.emitBoardRealtime(dto, "whiteboard:created");
    return dto;
  }

  async updateWhiteboard(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    boardId: string,
    input: UpdateWhiteboardDto
  ): Promise<WhiteboardDto> {
    const existing = await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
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
    if (input.title !== undefined) setFields.title = input.title;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.visibility !== undefined) setFields.visibility = input.visibility;
    if (input.background !== undefined) setFields.background = input.background;
    if (input.isArchived !== undefined) setFields.isArchived = input.isArchived;
    if (input.collaboratorIds !== undefined) {
      const merged = Array.from(
        new Set([existing.authorId.toString(), ...input.collaboratorIds])
      );
      setFields.collaboratorIds = await this.validateActiveCollaborators(
        workspaceId,
        merged
      );
    }

    const updated = await whiteboardRepository.updateByIdInWorkspace(
      workspaceId,
      boardId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Whiteboard not found.");
    }

    const dto = toWhiteboardDto(updated);
    this.emitBoardRealtime(dto, "whiteboard:updated");
    return dto;
  }

  async syncObjects(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    boardId: string,
    input: SyncWhiteboardObjectsDto
  ): Promise<{ whiteboard: WhiteboardDto; objects: WhiteboardObjectDto[] }> {
    await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );

    await this.validateEntityReferences(workspaceId, input.upsertObjects);

    const repoUpserts = input.upsertObjects.map((obj, idx) => ({
      workspaceId,
      whiteboardId: boardId,
      clientId: obj.clientId,
      type: obj.type,
      x: obj.x,
      y: obj.y,
      width: obj.width,
      height: obj.height,
      x2: obj.x2,
      y2: obj.y2,
      fromObjectId: obj.fromObjectId,
      toObjectId: obj.toObjectId,
      points: obj.points,
      text: obj.text,
      fillColor: obj.fillColor,
      strokeColor: obj.strokeColor,
      strokeWidth: obj.strokeWidth,
      fontSize: obj.fontSize,
      groupId: obj.groupId,
      zIndex: obj.zIndex ?? idx,
      entityRef: obj.entityRef,
      actorId,
    }));

    const { board, objects } = await withTransaction(async (session) => {
      await whiteboardRepository.bulkSyncObjects(
        workspaceId,
        boardId,
        repoUpserts,
        input.deleteClientIds,
        session
      );

      const bumped = await whiteboardRepository.updateByIdInWorkspace(
        workspaceId,
        boardId,
        { $inc: { version: 1 } },
        session
      );
      if (!bumped) {
        throw AppError.notFound("Whiteboard not found.");
      }

      const nextObjects = await whiteboardRepository.listObjects(
        workspaceId,
        boardId,
        session
      );
      return { board: bumped, objects: nextObjects };
    });

    const boardDto = toWhiteboardDto(board);
    const objectDtos = objects.map((o) => toWhiteboardObjectDto(o));

    const io = getSocketServer();
    if (io) {
      io.to(whiteboardRoomChannel(boardId)).emit("whiteboard:synced", {
        boardId,
        actorId,
        version: boardDto.version,
        upsertObjects: input.upsertObjects,
        deleteClientIds: input.deleteClientIds,
      });
    }

    return { whiteboard: boardDto, objects: objectDtos };
  }

  async listSnapshots(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    boardId: string
  ): Promise<WhiteboardSnapshotDto[]> {
    await this.assertCanAccessBoardById(
      workspaceId,
      userId,
      canManageWorkspace,
      boardId
    );
    const snapshots = await whiteboardRepository.listSnapshots(
      workspaceId,
      boardId
    );
    return snapshots.map((s) => toWhiteboardSnapshotDto(s));
  }

  async createSnapshot(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    boardId: string,
    input: CreateWhiteboardSnapshotDto
  ): Promise<WhiteboardSnapshotDto> {
    await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );

    const objects = await whiteboardRepository.listObjects(workspaceId, boardId);
    const payload = objects.map((o) => ({
      clientId: o.clientId,
      type: o.type,
      x: o.x,
      y: o.y,
      width: o.width,
      height: o.height,
      x2: o.x2,
      y2: o.y2,
      fromObjectId: o.fromObjectId,
      toObjectId: o.toObjectId,
      points: o.points,
      text: o.text,
      fillColor: o.fillColor,
      strokeColor: o.strokeColor,
      strokeWidth: o.strokeWidth,
      fontSize: o.fontSize,
      groupId: o.groupId,
      zIndex: o.zIndex,
      entityRef: o.entityRef,
      createdById: o.createdById,
    }));

    const created = await whiteboardRepository.createSnapshot({
      workspaceId,
      whiteboardId: boardId,
      title: input.title,
      createdById: actorId,
      objectCount: payload.length,
      objectsPayload: payload,
    });

    return toWhiteboardSnapshotDto(created);
  }

  async restoreSnapshot(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    boardId: string,
    snapshotId: string
  ): Promise<{ whiteboard: WhiteboardDto; objects: WhiteboardObjectDto[] }> {
    await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );

    const snapshot = await whiteboardRepository.findSnapshotById(
      workspaceId,
      boardId,
      snapshotId
    );
    if (!snapshot) {
      throw AppError.notFound("Whiteboard snapshot not found.");
    }

    const { board, objects } = await withTransaction(async (session) => {
      await whiteboardRepository.replaceAllObjects(
        workspaceId,
        boardId,
        snapshot.objectsPayload,
        actorId,
        session
      );
      const bumped = await whiteboardRepository.updateByIdInWorkspace(
        workspaceId,
        boardId,
        { $inc: { version: 1 } },
        session
      );
      if (!bumped) {
        throw AppError.notFound("Whiteboard not found.");
      }
      const nextObjects = await whiteboardRepository.listObjects(
        workspaceId,
        boardId,
        session
      );
      return { board: bumped, objects: nextObjects };
    });

    const boardDto = toWhiteboardDto(board);
    const objectDtos = objects.map((o) => toWhiteboardObjectDto(o));

    const io = getSocketServer();
    if (io) {
      io.to(whiteboardRoomChannel(boardId)).emit("whiteboard:restored", {
        boardId,
        whiteboard: boardDto,
        objects: objectDtos,
      });
    }

    return { whiteboard: boardDto, objects: objectDtos };
  }

  async listComments(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    boardId: string
  ): Promise<WhiteboardCommentDto[]> {
    await this.assertCanAccessBoardById(
      workspaceId,
      userId,
      canManageWorkspace,
      boardId
    );
    const comments = await whiteboardRepository.listComments(
      workspaceId,
      boardId
    );
    return comments.map((c) => toWhiteboardCommentDto(c));
  }

  async createComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    boardId: string,
    input: CreateWhiteboardCommentDto
  ): Promise<WhiteboardCommentDto> {
    await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );

    const created = await whiteboardRepository.createComment({
      workspaceId,
      whiteboardId: boardId,
      objectId: input.objectId,
      x: input.x,
      y: input.y,
      authorId: actorId,
      body: input.body,
    });

    const dto = toWhiteboardCommentDto(created);
    const io = getSocketServer();
    if (io) {
      io.to(whiteboardRoomChannel(boardId)).emit("whiteboard:commented", {
        boardId,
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
    boardId: string,
    commentId: string,
    input: UpdateWhiteboardCommentDto
  ): Promise<WhiteboardCommentDto> {
    await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );
    const existing = await whiteboardRepository.findCommentById(
      workspaceId,
      boardId,
      commentId
    );
    if (!existing) {
      throw AppError.notFound("Whiteboard comment not found.");
    }
    if (
      input.body !== undefined &&
      existing.authorId.toString() !== actorId &&
      !canManageWorkspace
    ) {
      throw AppError.forbidden("You can only edit your own comments.");
    }

    const setFields: Record<string, unknown> = {};
    if (input.body !== undefined) setFields.body = input.body;
    if (input.resolved !== undefined) {
      setFields.resolved = input.resolved;
      setFields.resolvedById = input.resolved ? actorId : null;
    }

    const updated = await whiteboardRepository.updateComment(
      workspaceId,
      boardId,
      commentId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Whiteboard comment not found.");
    }

    const dto = toWhiteboardCommentDto(updated);
    const io = getSocketServer();
    if (io) {
      io.to(whiteboardRoomChannel(boardId)).emit("whiteboard:commented", {
        boardId,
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
    boardId: string,
    commentId: string
  ): Promise<void> {
    await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );
    const existing = await whiteboardRepository.findCommentById(
      workspaceId,
      boardId,
      commentId
    );
    if (!existing) {
      throw AppError.notFound("Whiteboard comment not found.");
    }
    if (existing.authorId.toString() !== actorId && !canManageWorkspace) {
      throw AppError.forbidden("You can only delete your own comments.");
    }
    await whiteboardRepository.deleteComment(workspaceId, boardId, commentId);

    const io = getSocketServer();
    if (io) {
      io.to(whiteboardRoomChannel(boardId)).emit("whiteboard:commented", {
        boardId,
        commentId,
        action: "deleted",
      });
    }
  }

  async deleteWhiteboard(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    boardId: string
  ): Promise<void> {
    const existing = await this.assertCanAccessBoardById(
      workspaceId,
      actorId,
      canManageWorkspace,
      boardId
    );

    await withTransaction(async (session) => {
      const deleted = await whiteboardRepository.deleteByIdInWorkspace(
        workspaceId,
        boardId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Whiteboard not found.");
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "WHITEBOARD_DELETED",
        entityType: "WHITEBOARD",
        entityId: deleted._id.toString(),
        summary: `Deleted whiteboard "${deleted.title}"`,
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
    this.emitBoardRealtime(toWhiteboardDto(existing), "whiteboard:deleted");
  }
}

export const whiteboardService = new WhiteboardService();
