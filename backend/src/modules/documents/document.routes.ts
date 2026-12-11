import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createDocumentController,
  deleteDocumentController,
  getDocumentController,
  listDocumentsController,
  updateDocumentController,
} from "./document.controller.js";
import {
  createDocumentSchema,
  documentItemParamsSchema,
  documentWorkspaceParamsSchema,
  listDocumentsQuerySchema,
  updateDocumentSchema,
} from "./document.validation.js";

export const documentsRouter = Router({ mergeParams: true });

documentsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({
    params: documentWorkspaceParamsSchema,
    query: listDocumentsQuerySchema,
  }),
  listDocumentsController
);

documentsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("doc:create"),
  validate({
    params: documentWorkspaceParamsSchema,
    body: createDocumentSchema,
  }),
  createDocumentController
);

documentsRouter.get(
  "/:docId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: documentItemParamsSchema }),
  getDocumentController
);

documentsRouter.patch(
  "/:docId",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({
    params: documentItemParamsSchema,
    body: updateDocumentSchema,
  }),
  updateDocumentController
);

documentsRouter.delete(
  "/:docId",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({ params: documentItemParamsSchema }),
  deleteDocumentController
);
