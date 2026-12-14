import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { uploadRateLimiter } from "../../middleware/rate-limit.js";
import { uploadSingleFile } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createDocumentCommentController,
  createDocumentController,
  deleteDocumentCommentController,
  deleteDocumentController,
  getDocumentController,
  getDocumentMediaController,
  listDocumentCommentsController,
  listDocumentsController,
  listDocumentVersionsController,
  restoreDocumentVersionController,
  updateDocumentCommentController,
  updateDocumentController,
  uploadDocumentMediaController,
} from "./document.controller.js";
import {
  createDocumentCommentSchema,
  createDocumentSchema,
  documentCommentParamsSchema,
  documentItemParamsSchema,
  documentMediaParamsSchema,
  documentVersionParamsSchema,
  documentWorkspaceParamsSchema,
  listDocumentsQuerySchema,
  updateDocumentCommentSchema,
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

documentsRouter.get(
  "/:docId/versions",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: documentItemParamsSchema }),
  listDocumentVersionsController
);

documentsRouter.post(
  "/:docId/versions/:versionId/restore",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({ params: documentVersionParamsSchema }),
  restoreDocumentVersionController
);

documentsRouter.get(
  "/:docId/comments",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: documentItemParamsSchema }),
  listDocumentCommentsController
);

documentsRouter.post(
  "/:docId/comments",
  authenticate,
  workspaceContext,
  requirePermission("comment:create"),
  validate({
    params: documentItemParamsSchema,
    body: createDocumentCommentSchema,
  }),
  createDocumentCommentController
);

documentsRouter.patch(
  "/:docId/comments/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({
    params: documentCommentParamsSchema,
    body: updateDocumentCommentSchema,
  }),
  updateDocumentCommentController
);

documentsRouter.delete(
  "/:docId/comments/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: documentCommentParamsSchema }),
  deleteDocumentCommentController
);

documentsRouter.post(
  "/:docId/media",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  uploadRateLimiter,
  validate({ params: documentItemParamsSchema }),
  uploadSingleFile,
  uploadDocumentMediaController
);

documentsRouter.get(
  "/:docId/media/:mediaId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: documentMediaParamsSchema }),
  getDocumentMediaController
);
