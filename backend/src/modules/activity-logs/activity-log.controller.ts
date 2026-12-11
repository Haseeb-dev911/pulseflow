import type { NextFunction, Request, Response } from "express";
import { getValidatedQuery } from "../../middleware/validate.js";
import { sendPaginated } from "../../shared/utils/response.js";
import { activityLogService } from "./activity-log.service.js";
import type { ListActivityLogsQueryDto } from "./activity-log.validation.js";

export async function listActivityLogsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListActivityLogsQueryDto>(req);
    const { items, meta } = await activityLogService.listActivityLogs(
      req.workspace!.id,
      query
    );
    sendPaginated(res, items, meta, "Activity logs retrieved successfully.");
  } catch (err) {
    next(err);
  }
}
