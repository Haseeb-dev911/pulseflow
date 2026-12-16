import path from "node:path";
import mongoose from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { getStorageProvider } from "../../infrastructure/storage/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { assertSpaceAccess } from "../spaces/space.service.js";
import { taskRepository } from "../tasks/task.repository.js";
import { AttachmentModel } from "./attachment.model.js";
import {
  toAttachmentDto,
  type AttachmentDocument,
  type AttachmentDto,
} from "./attachment.model.js";
import { attachmentRepository } from "./attachment.repository.js";

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "attachment");
  const cleaned = base.replace(/[\r\n\0/\\"]+/g, "_").trim();
  return (cleaned || "attachment").slice(0, 255);
}

export class AttachmentService {
  async listTaskAttachments(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    taskId: string
  ): Promise<AttachmentDto[]> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      userId,
      canManageWorkspace
    );

    const attachments = await attachmentRepository.findByTaskId(
      workspaceId,
      taskId
    );
    return attachments.map((doc) => toAttachmentDto(doc));
  }

  async uploadAttachment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    file: Express.Multer.File
  ): Promise<AttachmentDto> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const safeName = sanitizeFilename(file.originalname);
    const extension = path.extname(file.originalname).toLowerCase();
    const storage = getStorageProvider();

    const uploadResult = await storage.upload({
      workspaceId,
      buffer: file.buffer,
      mimeType: file.mimetype,
      extension,
    });

    const attachmentId = new mongoose.Types.ObjectId();
    const downloadUrl = `/api/v1/workspaces/${workspaceId}/attachments/${attachmentId.toString()}/download`;

    let created: AttachmentDocument;
    try {
      created = await withTransaction(async (session) => {
        const doc = await attachmentRepository.create(
          {
            _id: attachmentId,
            workspaceId,
            taskId,
            name: safeName,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            storageKey: uploadResult.storageKey,
            storageProvider: uploadResult.provider,
            url: downloadUrl,
            uploadedById: actorId,
          },
          session
        );

        await attachmentRepository.incrementTaskAttachmentCount(
          workspaceId,
          taskId,
          1,
          session
        );

        await recordActivity({
          workspaceId,
          actorId,
          action: "ATTACHMENT_UPLOADED",
          entityType: "ATTACHMENT",
          entityId: doc._id.toString(),
          summary: `Uploaded attachment "${safeName}" to ${task.key}`,
          metadata: {
            taskId,
            mimeType: file.mimetype,
            sizeBytes: file.size,
          },
          session,
        });

        return doc;
      });
    } catch (err) {
      await storage.delete(uploadResult.storageKey).catch(() => undefined);
      throw err;
    }

    await invalidateWorkspaceCache(workspaceId);
    return toAttachmentDto(created);
  }

  async getDownloadStream(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    attachmentId: string
  ): Promise<{
    attachment: AttachmentDocument;
    stream: NodeJS.ReadableStream;
  }> {
    const attachment = await attachmentRepository.findByIdWithStorageKey(
      workspaceId,
      attachmentId
    );
    if (!attachment) {
      throw AppError.notFound("Attachment not found.");
    }

    const task = await taskRepository.findByIdInWorkspace(
      workspaceId,
      attachment.taskId.toString()
    );
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      userId,
      canManageWorkspace
    );

    const stream = await getStorageProvider().getStream(attachment.storageKey);
    return { attachment, stream };
  }

  async deleteAttachment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canUpdateTask: boolean,
    attachmentId: string
  ): Promise<void> {
    const existing = await attachmentRepository.findByIdWithStorageKey(
      workspaceId,
      attachmentId
    );
    if (!existing) {
      throw AppError.notFound("Attachment not found.");
    }

    const isUploader = existing.uploadedById.toString() === actorId;
    if (!isUploader && !canUpdateTask) {
      throw AppError.forbidden(
        "You do not have permission to delete this attachment."
      );
    }

    const task = await taskRepository.findByIdInWorkspace(
      workspaceId,
      existing.taskId.toString()
    );
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    await withTransaction(async (session) => {
      const deleted = await attachmentRepository.deleteByIdInWorkspace(
        workspaceId,
        attachmentId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Attachment not found.");
      }

      await attachmentRepository.incrementTaskAttachmentCount(
        workspaceId,
        task._id.toString(),
        -1,
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "ATTACHMENT_DELETED",
        entityType: "ATTACHMENT",
        entityId: deleted._id.toString(),
        summary: `Deleted attachment "${deleted.name}" from ${task.key}`,
        metadata: { taskId: task._id.toString() },
        session,
      });
    });

    const hasRemainingAttachment = await AttachmentModel.exists({
      workspaceId,
      storageKey: existing.storageKey,
    }).exec();
    const taskTemplateModel = mongoose.models.TaskTemplate;
    const hasRemainingTemplate = taskTemplateModel
      ? await taskTemplateModel
          .exists({
            workspaceId,
            "template.attachments.storageKey": existing.storageKey,
          })
          .exec()
      : null;

    if (!hasRemainingAttachment && !hasRemainingTemplate) {
      await getStorageProvider()
        .delete(existing.storageKey)
        .catch(() => undefined);
    }
    await invalidateWorkspaceCache(workspaceId);
  }
}

export const attachmentService = new AttachmentService();
