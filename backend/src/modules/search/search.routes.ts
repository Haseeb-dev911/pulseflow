import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import { searchWorkspaceController } from "./search.controller.js";
import {
  searchQuerySchema,
  searchWorkspaceParamsSchema,
} from "./search.validation.js";

export const searchRouter = Router({ mergeParams: true });

searchRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: searchWorkspaceParamsSchema,
    query: searchQuerySchema,
  }),
  searchWorkspaceController
);
