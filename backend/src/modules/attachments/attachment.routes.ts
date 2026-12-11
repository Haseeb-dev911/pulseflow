import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { uploadRateLimiter } from "../../middleware/rate-limit.js";
import { uploadSingleFile } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  deleteAttachmentController,
  downloadAttachmentController,
  listTaskAttachmentsController,
  uploadAttachmentController,
} from "./attachment.controller.js";
import {
  attachmentItemParamsSchema,
  taskAttachmentsParamsSchema,
} from "./attachment.validation.js";

export const taskAttachmentsRouter = Router({ mergeParams: true });

taskAttachmentsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: taskAttachmentsParamsSchema }),
  listTaskAttachmentsController
);

taskAttachmentsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  uploadRateLimiter,
  validate({ params: taskAttachmentsParamsSchema }),
  uploadSingleFile,
  uploadAttachmentController
);

export const workspaceAttachmentsRouter = Router({ mergeParams: true });

workspaceAttachmentsRouter.get(
  "/:attachmentId/download",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: attachmentItemParamsSchema }),
  downloadAttachmentController
);

workspaceAttachmentsRouter.delete(
  "/:attachmentId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: attachmentItemParamsSchema }),
  deleteAttachmentController
);
