import { hasPermission, type RbacSubject } from "../../shared/constants/rbac.js";
import { toDocumentDto, type DocumentDto } from "../documents/document.model.js";
import { DocumentModel } from "../documents/document.model.js";
import { toFolderDto, type FolderDto } from "../folders/folder.model.js";
import { FolderModel } from "../folders/folder.model.js";
import { toListDto, type ListDto } from "../lists/list.model.js";
import { ListModel } from "../lists/list.model.js";
import {
  toMembershipDto,
  type WorkspaceMembershipDto,
} from "../memberships/membership.model.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { toSpaceDto, type SpaceDto } from "../spaces/space.model.js";
import { spaceRepository } from "../spaces/space.repository.js";
import { canAccessSpace } from "../spaces/space.service.js";
import { type TaskDto, TaskModel } from "../tasks/task.model.js";
import { taskService } from "../tasks/task.service.js";
import { teamRepository } from "../teams/team.repository.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import type { SearchQueryDto } from "./search.validation.js";

export interface SearchMemberResultDto extends WorkspaceMembershipDto {
  user: UserSummaryDto;
}

export interface WorkspaceSearchResult {
  query: string;
  tasks: TaskDto[];
  spaces: SpaceDto[];
  folders: FolderDto[];
  lists: ListDto[];
  docs: DocumentDto[];
  members: SearchMemberResultDto[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class SearchService {
  async searchWorkspace(
    workspaceId: string,
    userId: string,
    subject: RbacSubject,
    queryInput: SearchQueryDto
  ): Promise<WorkspaceSearchResult> {
    const term = queryInput.q.trim();
    const limit = queryInput.limit ?? 10;

    if (!term) {
      return {
        query: "",
        tasks: [],
        spaces: [],
        folders: [],
        lists: [],
        docs: [],
        members: [],
      };
    }

    const regex = new RegExp(escapeRegex(term), "i");
    const canManageWorkspace = hasPermission(subject, "workspace:manage");
    const canViewSpaces = hasPermission(subject, "space:view");
    const canViewTasks = hasPermission(subject, "task:view");
    const canViewDocs = hasPermission(subject, "doc:view");
    const canViewMembers = hasPermission(subject, "member:view");

    const allSpaces = await spaceRepository.findAllInWorkspace(workspaceId);
    const visibleSpaces = allSpaces.filter((space) =>
      canAccessSpace(space, userId, canManageWorkspace)
    );
    const visibleSpaceIds = visibleSpaces.map((s) => s._id.toString());

    const matchingSpaces: SpaceDto[] = canViewSpaces
      ? visibleSpaces
          .filter(
            (space) =>
              regex.test(space.name) || regex.test(space.description ?? "")
          )
          .slice(0, limit)
          .map((s) => toSpaceDto(s))
      : [];

    const [taskDocs, folderDocs, listDocs, docRecords, memberResults] =
      await Promise.all([
        canViewTasks && visibleSpaceIds.length > 0
          ? TaskModel.find({
              workspaceId,
              spaceId: { $in: visibleSpaceIds },
              $or: [{ title: regex }, { key: regex }, { tags: regex }],
            })
              .sort({ updatedAt: -1 })
              .limit(limit)
              .exec()
          : Promise.resolve([]),
        canViewSpaces && visibleSpaceIds.length > 0
          ? FolderModel.find({
              workspaceId,
              spaceId: { $in: visibleSpaceIds },
              $or: [{ name: regex }, { description: regex }],
            })
              .sort({ order: 1, createdAt: 1 })
              .limit(limit)
              .exec()
          : Promise.resolve([]),
        canViewSpaces && visibleSpaceIds.length > 0
          ? ListModel.find({
              workspaceId,
              spaceId: { $in: visibleSpaceIds },
              $or: [{ name: regex }, { description: regex }],
            })
              .sort({ order: 1, createdAt: 1 })
              .limit(limit)
              .exec()
          : Promise.resolve([]),
        canViewDocs
          ? DocumentModel.find({
              workspaceId,
              spaceId: { $in: [...visibleSpaceIds, null] },
              $or: [{ title: regex }, { excerpt: regex }, { tags: regex }],
            })
              .sort({ updatedAt: -1 })
              .limit(limit)
              .exec()
          : Promise.resolve([]),
        canViewMembers
          ? this.searchMembers(workspaceId, regex, limit)
          : Promise.resolve([]),
      ]);

    const hydratedTasks = await taskService.hydrateTasks(workspaceId, taskDocs);

    return {
      query: term,
      tasks: hydratedTasks,
      spaces: matchingSpaces,
      folders: folderDocs.map((f) => toFolderDto(f)),
      lists: listDocs.map((l) => toListDto(l)),
      docs: docRecords.map((d) => toDocumentDto(d)),
      members: memberResults,
    };
  }

  private async searchMembers(
    workspaceId: string,
    regex: RegExp,
    limit: number
  ): Promise<SearchMemberResultDto[]> {
    const [memberships, teams] = await Promise.all([
      membershipRepository.findAllActiveInWorkspace(workspaceId),
      teamRepository.findAllInWorkspace(workspaceId),
    ]);

    if (memberships.length === 0) return [];

    const teamIdsByUserId = new Map<string, Set<string>>();
    for (const team of teams) {
      const teamId = team._id.toString();
      const leadId = team.leadId.toString();
      if (!teamIdsByUserId.has(leadId)) {
        teamIdsByUserId.set(leadId, new Set());
      }
      teamIdsByUserId.get(leadId)!.add(teamId);
      for (const memberId of team.memberIds) {
        const uid = memberId.toString();
        if (!teamIdsByUserId.has(uid)) {
          teamIdsByUserId.set(uid, new Set());
        }
        teamIdsByUserId.get(uid)!.add(teamId);
      }
    }

    const userIds = memberships.map((m) => m.userId.toString());
    const users = await userRepository.findByIds(userIds);
    const userById = new Map(users.map((u) => [u._id.toString(), u]));

    const matches: SearchMemberResultDto[] = [];
    for (const membership of memberships) {
      const uid = membership.userId.toString();
      const user = userById.get(uid);
      if (!user) continue;

      if (
        regex.test(user.name) ||
        regex.test(user.email) ||
        regex.test(user.title ?? "")
      ) {
        matches.push({
          ...toMembershipDto(
            membership,
            Array.from(teamIdsByUserId.get(uid) ?? [])
          ),
          user: toUserSummary(user),
        });
        if (matches.length >= limit) break;
      }
    }

    return matches;
  }
}

export const searchService = new SearchService();
