import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { goalService } from "./goal.service.js";
import type {
  CreateGoalDto,
  GoalItemParamsDto,
  GoalTargetParamsDto,
  ListGoalsQueryDto,
  UpdateGoalDto,
  UpdateGoalTargetProgressDto,
} from "./goal.validation.js";

export async function listGoalsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListGoalsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const goals = await goalService.listGoals(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );
    sendSuccess(res, goals, "Goals retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function getGoalController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { goalId } = getValidatedParams<GoalItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const goal = await goalService.getGoalById(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      goalId
    );
    sendSuccess(res, goal, "Goal retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function createGoalController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateGoalDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const goal = await goalService.createGoal(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );
    sendCreated(res, goal, "Goal created successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateGoalController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { goalId } = getValidatedParams<GoalItemParamsDto>(req);
    const body = getValidatedBody<UpdateGoalDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const goal = await goalService.updateGoal(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      goalId,
      body
    );
    sendSuccess(res, goal, "Goal updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateGoalTargetProgressController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { goalId, targetId } = getValidatedParams<GoalTargetParamsDto>(req);
    const body = getValidatedBody<UpdateGoalTargetProgressDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const canManageGoals = hasPermission(req.membership!.role, "goal:manage");
    const goal = await goalService.updateTargetProgress(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canManageGoals,
      goalId,
      targetId,
      body
    );
    sendSuccess(res, goal, "Target progress updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function listGoalHistoryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { goalId } = getValidatedParams<GoalItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const history = await goalService.listGoalHistory(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      goalId
    );
    sendSuccess(res, { history }, "Goal progress history retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteGoalController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { goalId } = getValidatedParams<GoalItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await goalService.deleteGoal(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      goalId
    );
    sendSuccess(res, { id: goalId }, "Goal deleted successfully.");
  } catch (error) {
    next(error);
  }
}
