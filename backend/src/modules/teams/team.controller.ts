import type { NextFunction, Request, Response } from "express";
import { getValidatedBody, getValidatedParams } from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { teamService } from "./team.service.js";
import type { CreateTeamDto, UpdateTeamDto } from "./team.validation.js";

export async function listTeamsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const teams = await teamService.listTeams(req.workspace!.id);
    sendSuccess(res, { teams }, "Teams retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createTeamController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateTeamDto>(req);
    const team = await teamService.createTeam(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendCreated(res, { team }, "Team created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateTeamController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { teamId } = getValidatedParams<{
      workspaceId: string;
      teamId: string;
    }>(req);
    const body = getValidatedBody<UpdateTeamDto>(req);
    const team = await teamService.updateTeam(
      req.workspace!.id,
      req.user!.id,
      teamId,
      body
    );
    sendSuccess(res, { team }, "Team updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteTeamController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { teamId } = getValidatedParams<{
      workspaceId: string;
      teamId: string;
    }>(req);
    await teamService.deleteTeam(req.workspace!.id, req.user!.id, teamId);
    sendSuccess(res, null, "Team deleted successfully.");
  } catch (err) {
    next(err);
  }
}
