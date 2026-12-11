import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  listMembersController,
  removeMemberController,
  updateMemberController,
} from "./membership.controller.js";
import {
  listMembersQuerySchema,
  memberParamsSchema,
  updateMemberSchema,
} from "./membership.validation.js";

export const membersRouter = Router({ mergeParams: true });

membersRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("member:view"),
  validate({ query: listMembersQuerySchema }),
  listMembersController
);

membersRouter.patch(
  "/:memberId",
  authenticate,
  workspaceContext,
  requirePermission("member:manage"),
  validate({ params: memberParamsSchema, body: updateMemberSchema }),
  updateMemberController
);

membersRouter.delete(
  "/:memberId",
  authenticate,
  workspaceContext,
  requirePermission("member:manage"),
  validate({ params: memberParamsSchema }),
  removeMemberController
);
