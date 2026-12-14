import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createGoalController,
  deleteGoalController,
  getGoalController,
  listGoalHistoryController,
  listGoalsController,
  updateGoalController,
  updateGoalTargetProgressController,
} from "./goal.controller.js";
import {
  createGoalSchema,
  goalItemParamsSchema,
  goalTargetParamsSchema,
  goalWorkspaceParamsSchema,
  listGoalsQuerySchema,
  updateGoalSchema,
  updateGoalTargetProgressSchema,
} from "./goal.validation.js";

export const goalsRouter = Router({ mergeParams: true });

goalsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("goal:view"),
  validate({
    params: goalWorkspaceParamsSchema,
    query: listGoalsQuerySchema,
  }),
  listGoalsController
);

goalsRouter.get(
  "/:goalId",
  authenticate,
  workspaceContext,
  requirePermission("goal:view"),
  validate({ params: goalItemParamsSchema }),
  getGoalController
);

goalsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("goal:manage"),
  validate({
    params: goalWorkspaceParamsSchema,
    body: createGoalSchema,
  }),
  createGoalController
);

goalsRouter.patch(
  "/:goalId",
  authenticate,
  workspaceContext,
  requirePermission("goal:manage"),
  validate({
    params: goalItemParamsSchema,
    body: updateGoalSchema,
  }),
  updateGoalController
);

goalsRouter.post(
  "/:goalId/targets/:targetId/progress",
  authenticate,
  workspaceContext,
  requirePermission("goal:view"),
  validate({
    params: goalTargetParamsSchema,
    body: updateGoalTargetProgressSchema,
  }),
  updateGoalTargetProgressController
);

goalsRouter.get(
  "/:goalId/history",
  authenticate,
  workspaceContext,
  requirePermission("goal:view"),
  validate({ params: goalItemParamsSchema }),
  listGoalHistoryController
);

goalsRouter.delete(
  "/:goalId",
  authenticate,
  workspaceContext,
  requirePermission("goal:manage"),
  validate({ params: goalItemParamsSchema }),
  deleteGoalController
);
