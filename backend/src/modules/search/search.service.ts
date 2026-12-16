import { hasPermission, type RbacSubject } from "../../shared/constants/rbac.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { toDocumentDto, type DocumentDto } from "../documents/document.model.js";
import { toFolderDto, type FolderDto } from "../folders/folder.model.js";
import { toListDto, type ListDto } from "../lists/list.model.js";
import {
  toMembershipDto,
  type WorkspaceMembershipDto,
} from "../memberships/membership.model.js";
import { toSpaceDto, type SpaceDto } from "../spaces/space.model.js";
import { getVisibleSpaceIds } from "../spaces/space.service.js";
import type { TaskDocument, TaskDto } from "../tasks/task.model.js";
import { taskService } from "../tasks/task.service.js";
import type { UserSummaryDto } from "../users/user.model.js";
import { toWhiteboardDto, type WhiteboardDto } from "../whiteboards/whiteboard.model.js";
import {
  searchRepository,
  type MatchedMemberRecord,
  type SearchRepoPage,
} from "./repositories/search.repository.js";
import {
  SEARCH_ENTITY_TYPES,
  type SearchEntityType,
  type SearchQueryDto,
} from "./search.validation.js";

export interface SearchMemberResultDto extends WorkspaceMembershipDto {
  user: UserSummaryDto;
}

export interface SearchHitDto {
  id: string;
  type: SearchEntityType;
  title: string;
  subtitle: string;
  badge?: string;
  color?: string;
  href: string;
  score: number;
  updatedAt?: string;
}

export type SearchTypeCounts = Record<SearchEntityType, number>;

export interface WorkspaceSearchResult {
  query: string;
  tasks: TaskDto[];
  spaces: SpaceDto[];
  folders: FolderDto[];
  lists: ListDto[];
  docs: DocumentDto[];
  whiteboards: WhiteboardDto[];
  members: SearchMemberResultDto[];
  items: SearchHitDto[];
  counts: SearchTypeCounts;
  total: number;
}

const MAX_MULTI_BUCKET_WINDOW = 200;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function emptyCounts(): SearchTypeCounts {
  return {
    TASK: 0,
    SPACE: 0,
    FOLDER: 0,
    LIST: 0,
    DOC: 0,
    WHITEBOARD: 0,
    MEMBER: 0,
  };
}

function computeRecencyBoost(isoDate?: string): number {
  if (!isoDate) return 0;
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return 0;
  const ageDays = Math.max(0, (Date.now() - ms) / (24 * 60 * 60 * 1000));
  return Math.max(0, Math.round((10 * Math.exp(-ageDays / 30)) * 100) / 100);
}

function computeRelevanceScore(params: {
  termLower: string;
  primary: string;
  exactKey?: string;
  secondary?: readonly (string | undefined)[];
  updatedAt?: string;
}): number {
  const { termLower, primary, exactKey, secondary = [], updatedAt } = params;
  const primaryLower = primary.toLowerCase();
  const keyLower = exactKey?.toLowerCase();

  let score: number;
  if (keyLower === termLower || primaryLower === termLower) {
    score = 100;
  } else if (
    (keyLower && keyLower.startsWith(termLower)) ||
    primaryLower.startsWith(termLower)
  ) {
    score = 75;
  } else if (
    primaryLower.includes(termLower) ||
    (keyLower && keyLower.includes(termLower))
  ) {
    score = 50;
  } else if (
    secondary.some((field) => field && field.toLowerCase().includes(termLower))
  ) {
    score = 25;
  } else {
    score = 10;
  }

  return Math.round((score + computeRecencyBoost(updatedAt)) * 100) / 100;
}

function sortHitsStably(hits: SearchHitDto[]): SearchHitDto[] {
  return [...hits].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aMs = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const bMs = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    if (bMs !== aMs) return bMs - aMs;
    const typeCmp = a.type.localeCompare(b.type);
    if (typeCmp !== 0) return typeCmp;
    return a.id.localeCompare(b.id);
  });
}

function emptyPage<T>(): Promise<SearchRepoPage<T>> {
  return Promise.resolve({ items: [], total: 0 });
}

export class SearchService {
  async searchWorkspace(
    workspaceId: string,
    userId: string,
    subject: RbacSubject,
    queryInput: SearchQueryDto
  ): Promise<{ result: WorkspaceSearchResult; meta: PaginationMeta }> {
    const term = queryInput.q.trim();
    const { page, limit, skip } = parsePagination(
      { page: queryInput.page, limit: queryInput.limit },
      10,
      50
    );
    const counts = emptyCounts();

    if (!term) {
      return {
        result: {
          query: "",
          tasks: [],
          spaces: [],
          folders: [],
          lists: [],
          docs: [],
          whiteboards: [],
          members: [],
          items: [],
          counts,
          total: 0,
        },
        meta: buildPaginationMeta(page, limit, 0),
      };
    }

    const enabledTypes = new Set<SearchEntityType>(
      queryInput.types && queryInput.types.length > 0
        ? queryInput.types
        : SEARCH_ENTITY_TYPES
    );
    const isSingleTypeQuery = enabledTypes.size === 1;
    const useWindowRanking =
      !isSingleTypeQuery || skip + limit <= MAX_MULTI_BUCKET_WINDOW;

    const bucketSkip = useWindowRanking ? 0 : skip;
    const bucketLimit = isSingleTypeQuery
      ? useWindowRanking
        ? MAX_MULTI_BUCKET_WINDOW
        : limit
      : Math.min(Math.max(skip + limit, 50), MAX_MULTI_BUCKET_WINDOW);

    const regex = new RegExp(escapeRegex(term), "i");
    const canManageWorkspace = hasPermission(subject, "workspace:manage");
    const canViewSpaces = hasPermission(subject, "space:view");
    const canViewTasks = hasPermission(subject, "task:view");
    const canViewDocs = hasPermission(subject, "doc:view");
    const canViewMembers = hasPermission(subject, "member:view");

    const needsSpaces =
      (canViewTasks && enabledTypes.has("TASK")) ||
      (canViewSpaces &&
        (enabledTypes.has("SPACE") ||
          enabledTypes.has("FOLDER") ||
          enabledTypes.has("LIST"))) ||
      (canViewDocs &&
        (enabledTypes.has("DOC") || enabledTypes.has("WHITEBOARD")));

    const visibleSpaceIds = needsSpaces
      ? await getVisibleSpaceIds(workspaceId, userId, canManageWorkspace, {
          isArchived: false,
        })
      : [];

    const [
      taskPage,
      spacePage,
      folderPage,
      listPage,
      docPage,
      whiteboardPage,
      memberPage,
    ] = await Promise.all([
      canViewTasks && enabledTypes.has("TASK")
        ? searchRepository.searchTasks({
            workspaceId,
            userId,
            visibleSpaceIds,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<never>(),
      canViewSpaces && enabledTypes.has("SPACE")
        ? searchRepository.searchSpaces({
            workspaceId,
            userId,
            canManageWorkspace,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<never>(),
      canViewSpaces && enabledTypes.has("FOLDER")
        ? searchRepository.searchFolders({
            workspaceId,
            visibleSpaceIds,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<never>(),
      canViewSpaces && enabledTypes.has("LIST")
        ? searchRepository.searchLists({
            workspaceId,
            visibleSpaceIds,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<never>(),
      canViewDocs && enabledTypes.has("DOC")
        ? searchRepository.searchDocuments({
            workspaceId,
            userId,
            canManageWorkspace,
            visibleSpaceIds,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<never>(),
      canViewDocs && enabledTypes.has("WHITEBOARD")
        ? searchRepository.searchWhiteboards({
            workspaceId,
            userId,
            canManageWorkspace,
            visibleSpaceIds,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<never>(),
      canViewMembers && enabledTypes.has("MEMBER")
        ? searchRepository.searchMembers({
            workspaceId,
            regex,
            skip: bucketSkip,
            limit: bucketLimit,
          })
        : emptyPage<MatchedMemberRecord>(),
    ]);

    const spaceDtos = spacePage.items.map((s) => toSpaceDto(s));
    const folderDtos = folderPage.items.map((f) => toFolderDto(f));
    const listDtos = listPage.items.map((l) => toListDto(l));
    const docDtos = docPage.items.map((d) => toDocumentDto(d));
    const whiteboardDtos = whiteboardPage.items.map((b) => toWhiteboardDto(b));
    const memberDtos: SearchMemberResultDto[] = memberPage.items.map((m) => ({
      ...toMembershipDto(m.membership, m.teamIds, m.customTag),
      user: m.user,
    }));

    counts.TASK = taskPage.total;
    counts.SPACE = spacePage.total;
    counts.FOLDER = folderPage.total;
    counts.LIST = listPage.total;
    counts.DOC = docPage.total;
    counts.WHITEBOARD = whiteboardPage.total;
    counts.MEMBER = memberPage.total;

    const total =
      counts.TASK +
      counts.SPACE +
      counts.FOLDER +
      counts.LIST +
      counts.DOC +
      counts.WHITEBOARD +
      counts.MEMBER;

    const termLower = term.toLowerCase();
    const taskHits: SearchHitDto[] = taskPage.items.map((t: TaskDocument) => {
      const updatedIso = t.updatedAt.toISOString();
      return {
        id: t._id.toString(),
        type: "TASK" as const,
        title: t.title,
        subtitle: t.key,
        badge: t.priority,
        href: `/spaces?spaceId=${t.spaceId.toString()}&listId=${t.listId.toString()}&taskId=${t._id.toString()}`,
        score: computeRelevanceScore({
          termLower,
          primary: t.title,
          exactKey: t.key,
          secondary: [...(t.tags ?? []), t.description],
          updatedAt: updatedIso,
        }),
        updatedAt: updatedIso,
      };
    });

    const sortedTaskHits = sortHitsStably(taskHits);
    const pagedHitsAll = sortHitsStably([
      ...taskHits,
      ...spaceDtos.map((s) => ({
        id: s.id,
        type: "SPACE" as const,
        title: s.name,
        subtitle: s.description || "Workspace space",
        badge: s.isPrivate ? "Private" : "Shared",
        color: s.color,
        href: `/spaces?spaceId=${s.id}`,
        score: computeRelevanceScore({
          termLower,
          primary: s.name,
          secondary: [s.description],
          updatedAt: s.createdAt,
        }),
        updatedAt: s.createdAt,
      })),
      ...folderDtos.map((f) => ({
        id: f.id,
        type: "FOLDER" as const,
        title: f.name,
        subtitle: f.description || "Folder",
        color: f.color,
        href: `/spaces?spaceId=${f.spaceId}`,
        score: computeRelevanceScore({
          termLower,
          primary: f.name,
          secondary: [f.description],
          updatedAt: f.createdAt,
        }),
        updatedAt: f.createdAt,
      })),
      ...listDtos.map((l) => ({
        id: l.id,
        type: "LIST" as const,
        title: l.name,
        subtitle: `${l.taskCount} tasks`,
        badge: l.defaultView,
        color: l.color,
        href: `/spaces?spaceId=${l.spaceId}&listId=${l.id}`,
        score: computeRelevanceScore({
          termLower,
          primary: l.name,
          secondary: [l.description],
          updatedAt: l.createdAt,
        }),
        updatedAt: l.createdAt,
      })),
      ...docDtos.map((d) => ({
        id: d.id,
        type: "DOC" as const,
        title: d.title,
        subtitle: d.excerpt || "Document",
        badge: d.visibility === "PRIVATE" ? "Private" : d.isPinned ? "Pinned" : "Doc",
        href: `/docs?docId=${d.id}`,
        score: computeRelevanceScore({
          termLower,
          primary: d.title,
          secondary: [d.excerpt, ...d.tags],
          updatedAt: d.updatedAt,
        }),
        updatedAt: d.updatedAt,
      })),
      ...whiteboardDtos.map((b) => ({
        id: b.id,
        type: "WHITEBOARD" as const,
        title: b.title,
        subtitle: b.description || "Whiteboard",
        badge: b.visibility === "PRIVATE" ? "Private" : "Whiteboard",
        href: `/whiteboards?boardId=${b.id}`,
        score: computeRelevanceScore({
          termLower,
          primary: b.title,
          secondary: [b.description],
          updatedAt: b.updatedAt,
        }),
        updatedAt: b.updatedAt,
      })),
      ...memberDtos.map((m) => ({
        id: m.id,
        type: "MEMBER" as const,
        title: m.user.name,
        subtitle: `${m.user.title} (${m.user.email})`,
        badge: m.customTag?.name ?? m.role,
        color: m.user.avatarColor,
        href: `/people?memberId=${m.id}`,
        score: computeRelevanceScore({
          termLower,
          primary: m.user.name,
          secondary: [m.user.email, m.user.title, m.customTag?.name],
          updatedAt: m.joinedAt,
        }),
        updatedAt: m.joinedAt,
      })),
    ]);

    const pagedHits = useWindowRanking
      ? pagedHitsAll.slice(skip, skip + limit)
      : pagedHitsAll;

    const selectedTaskOrder = isSingleTypeQuery
      ? pagedHits.filter((h) => h.type === "TASK").map((h) => h.id)
      : sortedTaskHits.slice(0, limit).map((h) => h.id);
    const taskDocById = new Map(
      taskPage.items.map((t) => [t._id.toString(), t] as const)
    );
    const orderedTaskDocs = selectedTaskOrder
      .map((id) => taskDocById.get(id))
      .filter((t): t is TaskDocument => t !== undefined);
    const hydratedTasks =
      orderedTaskDocs.length > 0
        ? await taskService.hydrateTasks(workspaceId, orderedTaskDocs)
        : [];

    function pickSlice<T extends { id: string }>(
      type: SearchEntityType,
      items: T[]
    ): T[] {
      const targetIds = isSingleTypeQuery
        ? pagedHits.filter((h) => h.type === type).map((h) => h.id)
        : pagedHitsAll
            .filter((h) => h.type === type)
            .slice(0, limit)
            .map((h) => h.id);
      const byId = new Map(items.map((item) => [item.id, item] as const));
      return targetIds
        .map((id) => byId.get(id))
        .filter((item): item is T => item !== undefined);
    }

    return {
      result: {
        query: term,
        tasks: hydratedTasks,
        spaces: pickSlice("SPACE", spaceDtos),
        folders: pickSlice("FOLDER", folderDtos),
        lists: pickSlice("LIST", listDtos),
        docs: pickSlice("DOC", docDtos),
        whiteboards: pickSlice("WHITEBOARD", whiteboardDtos),
        members: pickSlice("MEMBER", memberDtos),
        items: pagedHits,
        counts,
        total,
      },
      meta: buildPaginationMeta(page, limit, total),
    };
  }
}

export const searchService = new SearchService();
