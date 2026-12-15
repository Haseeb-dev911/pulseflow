import type { NextFunction, Request, Response } from "express";
import { getValidatedQuery } from "../../middleware/validate.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../shared/utils/pagination.js";
import { sendPaginated, sendSuccess } from "../../shared/utils/response.js";
import { toAutomationExecutionDto } from "./services/automation-execution.model.js";
import { automationExecutionRepository } from "./services/automation-execution.repository.js";
import { automationEngine } from "./services/automation-engine.service.js";
import type { ListAutomationExecutionsQueryDto } from "./automation.validation.js";

export async function listAutomationExecutionsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListAutomationExecutionsQueryDto>(req);
    const { page, limit, skip } = parsePagination(query, 20, 100);
    const { items, total } = await automationExecutionRepository.listByWorkspace(
      req.workspace!.id,
      { ruleId: query.ruleId, status: query.status },
      { skip, limit }
    );

    sendPaginated(
      res,
      items.map((item) => toAutomationExecutionDto(item)),
      buildPaginationMeta(page, limit, total),
      "Automation executions retrieved successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function listPredefinedAutomationCatalogController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rules = automationEngine.getRegisteredRules().map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      eventTypes: r.eventTypes,
    }));
    sendSuccess(
      res,
      { rules },
      "Backend automation catalog retrieved successfully."
    );
  } catch (err) {
    next(err);
  }
}
