import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  archiveListController,
  createListController,
  deleteListController,
  listListsController,
  restoreListController,
  updateListController,
} from "./list.controller.js";
import {
  createListSchema,
  listCollectionParamsSchema,
  listItemParamsSchema,
  listListsQuerySchema,
  updateListSchema,
} from "./list.validation.js";

export const listsRouter = Router({ mergeParams: true });

listsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("space:view"),
  validate({
    params: listCollectionParamsSchema,
    query: listListsQuerySchema,
  }),
  listListsController
);

listsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("list:create"),
  validate({
    params: listCollectionParamsSchema,
    body: createListSchema,
  }),
  createListController
);

listsRouter.patch(
  "/:listId",
  authenticate,
  workspaceContext,
  requirePermission("list:update"),
  validate({
    params: listItemParamsSchema,
    body: updateListSchema,
  }),
  updateListController
);

listsRouter.post(
  "/:listId/archive",
  authenticate,
  workspaceContext,
  requirePermission("list:update"),
  validate({ params: listItemParamsSchema }),
  archiveListController
);

listsRouter.post(
  "/:listId/restore",
  authenticate,
  workspaceContext,
  requirePermission("list:update"),
  validate({ params: listItemParamsSchema }),
  restoreListController
);

listsRouter.delete(
  "/:listId",
  authenticate,
  workspaceContext,
  requirePermission("list:delete"),
  validate({ params: listItemParamsSchema }),
  deleteListController
);
