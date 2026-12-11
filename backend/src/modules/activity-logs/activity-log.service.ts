import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import type { RecordActivityInput } from "../workspaces/workspace-hooks.port.js";
import { toActivityLogDto, type ActivityLogDto } from "./activity-log.model.js";
import { activityLogRepository } from "./activity-log.repository.js";
import type { ListActivityLogsQueryDto } from "./activity-log.validation.js";

export interface HydratedActivityLogDto extends ActivityLogDto {
  actor?: UserSummaryDto;
}

export async function recordActivity(input: RecordActivityInput): Promise<void> {
  await activityLogRepository.create(
    {
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary,
      metadata: input.metadata,
    },
    input.session
  );
}

export class ActivityLogService {
  async listActivityLogs(
    workspaceId: string,
    query: ListActivityLogsQueryDto
  ): Promise<{ items: HydratedActivityLogDto[]; meta: PaginationMeta }> {
    const pagination = parsePagination({ page: query.page, limit: query.limit }, 20, 100);

    const { items, total } = await activityLogRepository.listPaginated(
      workspaceId,
      {
        entityType: query.entityType,
        entityId: query.entityId,
      },
      { skip: pagination.skip, limit: pagination.limit }
    );

    const actorIds = Array.from(new Set(items.map((item) => item.actorId.toString())));
    const actors = await userRepository.findByIds(actorIds);
    const actorById = new Map<string, UserSummaryDto>();
    for (const actor of actors) {
      const summary = toUserSummary(actor);
      actorById.set(summary.id, summary);
    }

    const hydrated: HydratedActivityLogDto[] = items.map((doc) => {
      const dto = toActivityLogDto(doc);
      return {
        ...dto,
        actor: actorById.get(dto.actorId),
      };
    });

    return {
      items: hydrated,
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }
}

export const activityLogService = new ActivityLogService();
