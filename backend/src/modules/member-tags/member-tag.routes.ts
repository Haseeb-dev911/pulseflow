import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createMemberTagController,
  deleteMemberTagController,
  listMemberTagsController,
  updateMemberTagController,
} from "./member-tag.controller.js";
import {
  createMemberTagSchema,
  memberTagParamsSchema,
  memberTagWorkspaceParamsSchema,
  updateMemberTagSchema,
} from "./member-tag.validation.js";

export const memberTagsRouter = Router({ mergeParams: true });

memberTagsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("member:view"),
  validate({ params: memberTagWorkspaceParamsSchema }),
  listMemberTagsController
);

memberTagsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("member:manage"),
  validate({ params: memberTagWorkspaceParamsSchema, body: createMemberTagSchema }),
  createMemberTagController
);

memberTagsRouter.patch(
  "/:tagId",
  authenticate,
  workspaceContext,
  requirePermission("member:manage"),
  validate({ params: memberTagParamsSchema, body: updateMemberTagSchema }),
  updateMemberTagController
);

memberTagsRouter.delete(
  "/:tagId",
  authenticate,
  workspaceContext,
  requirePermission("member:manage"),
  validate({ params: memberTagParamsSchema }),
  deleteMemberTagController
);
