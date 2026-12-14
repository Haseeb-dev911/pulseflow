import type { ClientSession } from "mongoose";
import {
  WhiteboardCommentModel,
  type WhiteboardCommentDocument,
} from "./whiteboard-comment.model.js";
import {
  WhiteboardObjectModel,
  type IWhiteboardEntityRef,
  type IWhiteboardPoint,
  type WhiteboardObjectDocument,
  type WhiteboardObjectType,
} from "./whiteboard-object.model.js";
import {
  WhiteboardSnapshotModel,
  type WhiteboardSnapshotDocument,
} from "./whiteboard-snapshot.model.js";
import {
  WhiteboardModel,
  type WhiteboardBackground,
  type WhiteboardDocument,
  type WhiteboardVisibility,
} from "./whiteboard.model.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface UpsertWhiteboardObjectRepoItem {
  workspaceId: string;
  whiteboardId: string;
  clientId: string;
  type: WhiteboardObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  x2?: number;
  y2?: number;
  fromObjectId?: string;
  toObjectId?: string;
  points?: IWhiteboardPoint[];
  text?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  fontSize?: number;
  groupId?: string;
  zIndex: number;
  entityRef?: IWhiteboardEntityRef;
  actorId: string;
}

export class WhiteboardRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    visibleSpaceIds: readonly string[],
    filter?: { spaceId?: string; isArchived?: boolean; search?: string }
  ): Promise<WhiteboardDocument[]> {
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

    if (filter?.search) {
      const regex = new RegExp(escapeRegex(filter.search), "i");
      andClauses.push({ $or: [{ title: regex }, { description: regex }] });
    }

    return WhiteboardModel.find({ $and: andClauses })
      .sort({ updatedAt: -1 })
      .exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    boardId: string,
    session?: ClientSession
  ): Promise<WhiteboardDocument | null> {
    const query = WhiteboardModel.findOne({ _id: boardId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(input: {
    workspaceId: string;
    spaceId: string | null;
    title: string;
    description: string;
    visibility: WhiteboardVisibility;
    background: WhiteboardBackground;
    authorId: string;
    collaboratorIds: string[];
  }): Promise<WhiteboardDocument> {
    const [created] = await WhiteboardModel.create([input]);
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    boardId: string,
    update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
    session?: ClientSession
  ): Promise<WhiteboardDocument | null> {
    const query = WhiteboardModel.findOneAndUpdate(
      { _id: boardId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async listObjects(
    workspaceId: string,
    boardId: string,
    session?: ClientSession
  ): Promise<WhiteboardObjectDocument[]> {
    const query = WhiteboardObjectModel.find({
      workspaceId,
      whiteboardId: boardId,
    }).sort({ zIndex: 1, createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async bulkSyncObjects(
    workspaceId: string,
    boardId: string,
    upsertItems: readonly UpsertWhiteboardObjectRepoItem[],
    deleteClientIds: readonly string[],
    session?: ClientSession
  ): Promise<void> {
    if (deleteClientIds.length > 0) {
      const delQuery = WhiteboardObjectModel.deleteMany({
        workspaceId,
        whiteboardId: boardId,
        clientId: { $in: deleteClientIds },
      });
      if (session) delQuery.session(session);
      await delQuery.exec();
    }

    if (upsertItems.length > 0) {
      const ops = upsertItems.map((item) => ({
        updateOne: {
          filter: {
            workspaceId,
            whiteboardId: boardId,
            clientId: item.clientId,
          },
          update: {
            $set: {
              type: item.type,
              x: item.x,
              y: item.y,
              width: item.width,
              height: item.height,
              x2: item.x2,
              y2: item.y2,
              fromObjectId: item.fromObjectId,
              toObjectId: item.toObjectId,
              points: item.points,
              text: item.text,
              fillColor: item.fillColor,
              strokeColor: item.strokeColor,
              strokeWidth: item.strokeWidth ?? 2,
              fontSize: item.fontSize ?? 14,
              groupId: item.groupId,
              zIndex: item.zIndex,
              entityRef: item.entityRef,
              updatedById: item.actorId,
            },
            $setOnInsert: {
              workspaceId,
              whiteboardId: boardId,
              clientId: item.clientId,
              createdById: item.actorId,
            },
          },
          upsert: true,
        },
      }));
      await WhiteboardObjectModel.bulkWrite(ops, session ? { session } : {});
    }
  }

  async replaceAllObjects(
    workspaceId: string,
    boardId: string,
    objects: readonly Record<string, unknown>[],
    actorId: string,
    session?: ClientSession
  ): Promise<void> {
    const delQuery = WhiteboardObjectModel.deleteMany({
      workspaceId,
      whiteboardId: boardId,
    });
    if (session) delQuery.session(session);
    await delQuery.exec();

    if (objects.length > 0) {
      const docs = objects.map((obj) => ({
        ...obj,
        workspaceId,
        whiteboardId: boardId,
        updatedById: actorId,
        createdById: obj.createdById ?? actorId,
      }));
      await WhiteboardObjectModel.insertMany(
        docs,
        session ? { session } : {}
      );
    }
  }

  async listSnapshots(
    workspaceId: string,
    boardId: string
  ): Promise<WhiteboardSnapshotDocument[]> {
    return WhiteboardSnapshotModel.find({
      workspaceId,
      whiteboardId: boardId,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .exec();
  }

  async findSnapshotById(
    workspaceId: string,
    boardId: string,
    snapshotId: string
  ): Promise<WhiteboardSnapshotDocument | null> {
    return WhiteboardSnapshotModel.findOne({
      _id: snapshotId,
      workspaceId,
      whiteboardId: boardId,
    }).exec();
  }

  async createSnapshot(input: {
    workspaceId: string;
    whiteboardId: string;
    title: string;
    createdById: string;
    objectCount: number;
    objectsPayload: Record<string, unknown>[];
  }): Promise<WhiteboardSnapshotDocument> {
    const [created] = await WhiteboardSnapshotModel.create([input]);
    return created;
  }

  async listComments(
    workspaceId: string,
    boardId: string
  ): Promise<WhiteboardCommentDocument[]> {
    return WhiteboardCommentModel.find({
      workspaceId,
      whiteboardId: boardId,
    })
      .sort({ createdAt: 1 })
      .exec();
  }

  async findCommentById(
    workspaceId: string,
    boardId: string,
    commentId: string
  ): Promise<WhiteboardCommentDocument | null> {
    return WhiteboardCommentModel.findOne({
      _id: commentId,
      workspaceId,
      whiteboardId: boardId,
    }).exec();
  }

  async createComment(input: {
    workspaceId: string;
    whiteboardId: string;
    objectId?: string;
    x?: number;
    y?: number;
    authorId: string;
    body: string;
  }): Promise<WhiteboardCommentDocument> {
    const [created] = await WhiteboardCommentModel.create([input]);
    return created;
  }

  async updateComment(
    workspaceId: string,
    boardId: string,
    commentId: string,
    update: { $set: Record<string, unknown> }
  ): Promise<WhiteboardCommentDocument | null> {
    return WhiteboardCommentModel.findOneAndUpdate(
      { _id: commentId, workspaceId, whiteboardId: boardId },
      update,
      { new: true, runValidators: true }
    ).exec();
  }

  async deleteComment(
    workspaceId: string,
    boardId: string,
    commentId: string
  ): Promise<WhiteboardCommentDocument | null> {
    return WhiteboardCommentModel.findOneAndDelete({
      _id: commentId,
      workspaceId,
      whiteboardId: boardId,
    }).exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    boardId: string,
    session?: ClientSession
  ): Promise<WhiteboardDocument | null> {
    const opts = session ? { session } : undefined;
    const deleted = await WhiteboardModel.findOneAndDelete(
      { _id: boardId, workspaceId },
      opts
    ).exec();
    if (deleted) {
      await Promise.all([
        WhiteboardObjectModel.deleteMany(
          { workspaceId, whiteboardId: boardId },
          opts
        ).exec(),
        WhiteboardSnapshotModel.deleteMany(
          { workspaceId, whiteboardId: boardId },
          opts
        ).exec(),
        WhiteboardCommentModel.deleteMany(
          { workspaceId, whiteboardId: boardId },
          opts
        ).exec(),
      ]);
    }
    return deleted;
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      WhiteboardModel.deleteMany({ workspaceId }, opts).exec(),
      WhiteboardObjectModel.deleteMany({ workspaceId }, opts).exec(),
      WhiteboardSnapshotModel.deleteMany({ workspaceId }, opts).exec(),
      WhiteboardCommentModel.deleteMany({ workspaceId }, opts).exec(),
    ]);
  }
}

export const whiteboardRepository = new WhiteboardRepository();
