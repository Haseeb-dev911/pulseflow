import type { NextFunction, Request, Response } from "express";
import { getValidatedParams } from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { attachmentService } from "./attachment.service.js";
import type {
  AttachmentItemParamsDto,
  TaskAttachmentsParamsDto,
} from "./attachment.validation.js";

function buildSafeContentDisposition(filename: string): string {
  const asciiFallback =
    filename
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\;/\r\n]/g, "_")
      .trim() || "attachment";
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function listTaskAttachmentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<TaskAttachmentsParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const attachments = await attachmentService.listTaskAttachments(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId
    );

    sendSuccess(res, { attachments }, "Attachments retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function uploadAttachmentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<TaskAttachmentsParamsDto>(req);
    if (!req.file) {
      throw AppError.badRequest('A file upload in field "file" is required.');
    }

    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const attachment = await attachmentService.uploadAttachment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      req.file
    );

    sendCreated(res, { attachment }, "Attachment uploaded successfully.");
  } catch (err) {
    next(err);
  }
}

export async function downloadAttachmentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { attachmentId } = getValidatedParams<AttachmentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const { attachment, stream } = await attachmentService.getDownloadStream(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      attachmentId
    );

    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader(
      "Content-Disposition",
      buildSafeContentDisposition(attachment.name)
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Length", String(attachment.sizeBytes));

    stream.on("error", (err) => {
      if (!res.headersSent) {
        next(err);
      } else {
        res.destroy(err);
      }
    });

    stream.pipe(res);
  } catch (err) {
    next(err);
  }
}

export async function deleteAttachmentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { attachmentId } = getValidatedParams<AttachmentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const canUpdateTask = hasPermission(req.membership!.role, "task:update");

    await attachmentService.deleteAttachment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canUpdateTask,
      attachmentId
    );

    sendSuccess(res, null, "Attachment deleted successfully.");
  } catch (err) {
    next(err);
  }
}
