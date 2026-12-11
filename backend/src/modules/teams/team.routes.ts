import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createTeamController,
  deleteTeamController,
  listTeamsController,
  updateTeamController,
} from "./team.controller.js";
import {
  createTeamSchema,
  teamParamsSchema,
  updateTeamSchema,
} from "./team.validation.js";

export const teamsRouter = Router({ mergeParams: true });

teamsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("member:view"),
  listTeamsController
);

teamsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("team:manage"),
  validate({ body: createTeamSchema }),
  createTeamController
);

teamsRouter.patch(
  "/:teamId",
  authenticate,
  workspaceContext,
  requirePermission("team:manage"),
  validate({ params: teamParamsSchema, body: updateTeamSchema }),
  updateTeamController
);

teamsRouter.delete(
  "/:teamId",
  authenticate,
  workspaceContext,
  requirePermission("team:manage"),
  validate({ params: teamParamsSchema }),
  deleteTeamController
);
