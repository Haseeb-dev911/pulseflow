import mongoose from "mongoose";
import { DocumentModel, type DocumentRecord } from "../../documents/document.model.js";
import { FolderModel, type FolderDocument } from "../../folders/folder.model.js";
import { ListModel, type ListDocument } from "../../lists/list.model.js";
import { toMemberTagDto, type MemberTagDto } from "../../member-tags/member-tag.model.js";
import { WorkspaceMembershipModel, type WorkspaceMembershipDocument } from "../../memberships/membership.model.js";
import { SpaceModel, type SpaceDocument } from "../../spaces/space.model.js";
import { TaskModel, type TaskDocument } from "../../tasks/task.model.js";
import { TeamModel } from "../../teams/team.model.js";
import { toUserSummary, type UserDocument, type UserSummaryDto } from "../../users/user.model.js";
import { WhiteboardModel, type WhiteboardDocument } from "../../whiteboards/whiteboard.model.js";

export interface SearchBucketInput {
  workspaceId: string;
  regex: RegExp;
  skip: number;
  limit: number;
}

export interface SearchTasksInput extends SearchBucketInput {
  userId: string;
  visibleSpaceIds: readonly string[];
}

export interface SearchHierarchyInput extends SearchBucketInput {
  visibleSpaceIds: readonly string[];
}

export interface SearchSpacesInput extends SearchBucketInput {
  userId: string;
  canManageWorkspace: boolean;
}

export interface SearchProtectedContentInput extends SearchBucketInput {
  userId: string;
  canManageWorkspace: boolean;
  visibleSpaceIds: readonly string[];
}

export interface SearchRepoPage<T> {
  items: T[];
  total: number;
}

export interface MatchedMemberRecord {
  membership: WorkspaceMembershipDocument;
  user: UserSummaryDto;
  teamIds: string[];
  customTag: MemberTagDto | null;
}

interface AggregatedMemberRow {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: WorkspaceMembershipDocument["role"];
  customTagId?: mongoose.Types.ObjectId | null;
  customPermissions?: WorkspaceMembershipDocument["customPermissions"];
  inviteStatus: WorkspaceMembershipDocument["inviteStatus"];
  invitedById?: mongoose.Types.ObjectId;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  userDoc: UserDocument;
  tagDoc?: {
    _id: mongoose.Types.ObjectId;
    workspaceId: mongoose.Types.ObjectId;
    name: string;
    slug: string;
    color: string;
    description: string;
    createdById: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
  } | null;
}

export class SearchRepository {
  async searchTasks(
    input: SearchTasksInput
  ): Promise<SearchRepoPage<TaskDocument>> {
    const accessClause =
      input.visibleSpaceIds.length > 0
        ? {
            $or: [
              { spaceId: { $in: input.visibleSpaceIds } },
              { assigneeIds: input.userId },
              { reporterId: input.userId },
            ],
          }
        : {
            $or: [
              { assigneeIds: input.userId },
              { reporterId: input.userId },
            ],
          };

    const mongoFilter = {
      $and: [
        { workspaceId: input.workspaceId },
        { isArchived: { $ne: true } },
        accessClause,
        {
          $or: [
            { title: input.regex },
            { key: input.regex },
            { tags: input.regex },
            { description: input.regex },
          ],
        },
      ],
    };

    const [items, total] = await Promise.all([
      TaskModel.find(mongoFilter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip(input.skip)
        .limit(input.limit)
        .exec(),
      TaskModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async searchSpaces(
    input: SearchSpacesInput
  ): Promise<SearchRepoPage<SpaceDocument>> {
    const andClauses: Record<string, unknown>[] = [
      { workspaceId: input.workspaceId },
      { isArchived: { $ne: true } },
      { $or: [{ name: input.regex }, { description: input.regex }] },
    ];

    if (!input.canManageWorkspace) {
      andClauses.push({
        $or: [{ isPrivate: { $ne: true } }, { memberIds: input.userId }],
      });
    }

    const mongoFilter = { $and: andClauses };

    const [items, total] = await Promise.all([
      SpaceModel.find(mongoFilter)
        .sort({ order: 1, createdAt: 1, _id: 1 })
        .skip(input.skip)
        .limit(input.limit)
        .exec(),
      SpaceModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async searchFolders(
    input: SearchHierarchyInput
  ): Promise<SearchRepoPage<FolderDocument>> {
    if (input.visibleSpaceIds.length === 0) {
      return { items: [], total: 0 };
    }

    const mongoFilter = {
      workspaceId: input.workspaceId,
      spaceId: { $in: input.visibleSpaceIds },
      isArchived: { $ne: true },
      $or: [{ name: input.regex }, { description: input.regex }],
    };

    const [items, total] = await Promise.all([
      FolderModel.find(mongoFilter)
        .sort({ order: 1, createdAt: 1, _id: 1 })
        .skip(input.skip)
        .limit(input.limit)
        .exec(),
      FolderModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async searchLists(
    input: SearchHierarchyInput
  ): Promise<SearchRepoPage<ListDocument>> {
    if (input.visibleSpaceIds.length === 0) {
      return { items: [], total: 0 };
    }

    const mongoFilter = {
      workspaceId: input.workspaceId,
      spaceId: { $in: input.visibleSpaceIds },
      isArchived: { $ne: true },
      $or: [{ name: input.regex }, { description: input.regex }],
    };

    const [items, total] = await Promise.all([
      ListModel.find(mongoFilter)
        .sort({ order: 1, createdAt: 1, _id: 1 })
        .skip(input.skip)
        .limit(input.limit)
        .exec(),
      ListModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async searchDocuments(
    input: SearchProtectedContentInput
  ): Promise<SearchRepoPage<DocumentRecord>> {
    const andClauses: Record<string, unknown>[] = [
      { workspaceId: input.workspaceId },
      { spaceId: { $in: [...input.visibleSpaceIds, null] } },
      { isArchived: { $ne: true } },
      {
        $or: [
          { title: input.regex },
          { excerpt: input.regex },
          { tags: input.regex },
        ],
      },
    ];

    if (!input.canManageWorkspace) {
      andClauses.push({
        $or: [
          { visibility: { $ne: "PRIVATE" } },
          { authorId: input.userId },
          { collaboratorIds: input.userId },
        ],
      });
    }

    const mongoFilter = { $and: andClauses };

    const [items, total] = await Promise.all([
      DocumentModel.find(mongoFilter)
        .sort({ isPinned: -1, updatedAt: -1, _id: -1 })
        .skip(input.skip)
        .limit(input.limit)
        .exec(),
      DocumentModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async searchWhiteboards(
    input: SearchProtectedContentInput
  ): Promise<SearchRepoPage<WhiteboardDocument>> {
    const andClauses: Record<string, unknown>[] = [
      { workspaceId: input.workspaceId },
      { spaceId: { $in: [...input.visibleSpaceIds, null] } },
      { isArchived: { $ne: true } },
      { $or: [{ title: input.regex }, { description: input.regex }] },
    ];

    if (!input.canManageWorkspace) {
      andClauses.push({
        $or: [
          { visibility: { $ne: "PRIVATE" } },
          { authorId: input.userId },
          { collaboratorIds: input.userId },
        ],
      });
    }

    const mongoFilter = { $and: andClauses };

    const [items, total] = await Promise.all([
      WhiteboardModel.find(mongoFilter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip(input.skip)
        .limit(input.limit)
        .exec(),
      WhiteboardModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async searchMembers(
    input: SearchBucketInput
  ): Promise<SearchRepoPage<MatchedMemberRecord>> {
    const workspaceObjId = new mongoose.Types.ObjectId(input.workspaceId);

    const [aggResult] = await WorkspaceMembershipModel.aggregate<{
      items: AggregatedMemberRow[];
      total: Array<{ count: number }>;
    }>([
      {
        $match: {
          workspaceId: workspaceObjId,
          inviteStatus: "ACTIVE",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "userDoc",
        },
      },
      { $unwind: "$userDoc" },
      {
        $lookup: {
          from: "member_tags",
          localField: "customTagId",
          foreignField: "_id",
          as: "tagDoc",
        },
      },
      {
        $unwind: {
          path: "$tagDoc",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $or: [
            { "userDoc.name": input.regex },
            { "userDoc.email": input.regex },
            { "userDoc.title": input.regex },
            { "tagDoc.name": input.regex },
          ],
        },
      },
      {
        $facet: {
          items: [
            { $sort: { "userDoc.name": 1, _id: 1 } },
            { $skip: input.skip },
            { $limit: input.limit },
          ],
          total: [{ $count: "count" }],
        },
      },
    ]).exec();

    const matchedRows = aggResult?.items ?? [];
    const total = aggResult?.total[0]?.count ?? 0;

    if (matchedRows.length === 0) {
      return { items: [], total };
    }

    const matchedUserIds = matchedRows.map((row) => row.userId);
    const teams = await TeamModel.find(
      {
        workspaceId: input.workspaceId,
        $or: [
          { leadId: { $in: matchedUserIds } },
          { memberIds: { $in: matchedUserIds } },
        ],
      },
      { _id: 1, leadId: 1, memberIds: 1 }
    )
      .lean()
      .exec();

    const teamIdsByUserId = new Map<string, Set<string>>();
    for (const team of teams) {
      const teamId = team._id.toString();
      const leadId = team.leadId.toString();
      if (!teamIdsByUserId.has(leadId)) {
        teamIdsByUserId.set(leadId, new Set());
      }
      teamIdsByUserId.get(leadId)!.add(teamId);

      for (const mId of team.memberIds) {
        const uid = mId.toString();
        if (!teamIdsByUserId.has(uid)) {
          teamIdsByUserId.set(uid, new Set());
        }
        teamIdsByUserId.get(uid)!.add(teamId);
      }
    }

    const items: MatchedMemberRecord[] = matchedRows.map((row) => {
      const membershipDoc = new WorkspaceMembershipModel({
        _id: row._id,
        workspaceId: row.workspaceId,
        userId: row.userId,
        role: row.role,
        customTagId: row.customTagId ?? null,
        customPermissions: row.customPermissions ?? { grant: [], deny: [] },
        inviteStatus: row.inviteStatus,
        invitedById: row.invitedById,
        joinedAt: row.joinedAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      });
      const uid = row.userId.toString();

      return {
        membership: membershipDoc,
        user: toUserSummary(row.userDoc),
        teamIds: Array.from(teamIdsByUserId.get(uid) ?? []),
        customTag: row.tagDoc ? toMemberTagDto(row.tagDoc) : null,
      };
    });

    return { items, total };
  }
}

export const searchRepository = new SearchRepository();
