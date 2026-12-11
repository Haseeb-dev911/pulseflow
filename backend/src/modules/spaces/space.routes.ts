import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  addSpaceMemberController,
  archiveSpaceController,
  createSpaceController,
  deleteSpaceController,
  listSpacesController,
  removeSpaceMemberController,
  restoreSpaceController,
  updateSpaceController,
} from "./space.controller.js";
import {
  addSpaceMemberSchema,
  createSpaceSchema,
  listSpacesQuerySchema,
  spaceMemberParamsSchema,
  spaceParamsSchema,
  updateSpaceSchema,
} from "./space.validation.js";

export const spacesRouter = Router({ mergeParams: true });

spacesRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("space:view"),
  validate({ query: listSpacesQuerySchema }),
  listSpacesController
);

spacesRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("space:create"),
  validate({ body: createSpaceSchema }),
  createSpaceController
);

spacesRouter.patch(
  "/:spaceId",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: spaceParamsSchema, body: updateSpaceSchema }),
  updateSpaceController
);

spacesRouter.post(
  "/:spaceId/archive",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: spaceParamsSchema }),
  archiveSpaceController
);

spacesRouter.post(
  "/:spaceId/restore",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: spaceParamsSchema }),
  restoreSpaceController
);

spacesRouter.delete(
  "/:spaceId",
  authenticate,
  workspaceContext,
  requirePermission("space:delete"),
  validate({ params: spaceParamsSchema }),
  deleteSpaceController
);

spacesRouter.post(
  "/:spaceId/members",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: spaceParamsSchema, body: addSpaceMemberSchema }),
  addSpaceMemberController
);

spacesRouter.delete(
  "/:spaceId/members/:userId",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: spaceMemberParamsSchema }),
  removeSpaceMemberController
);
