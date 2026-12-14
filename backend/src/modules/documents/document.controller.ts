import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { documentService } from "./document.service.js";
import type {
  CreateDocumentCommentDto,
  CreateDocumentDto,
  DocumentCommentParamsDto,
  DocumentItemParamsDto,
  DocumentMediaParamsDto,
  DocumentVersionParamsDto,
  ListDocumentsQueryDto,
  UpdateDocumentCommentDto,
  UpdateDocumentDto,
} from "./document.validation.js";

function buildInlineContentDisposition(filename: string): string {
  const asciiFallback =
    filename
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\;/\r\n]/g, "_")
      .trim() || "image";
  const encoded = encodeURIComponent(filename);
  return `inline; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function listDocumentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListDocumentsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const docs = await documentService.listDocuments(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );
    sendSuccess(res, docs, "Documents retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function getDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const doc = await documentService.getDocumentById(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId
    );
    sendSuccess(res, doc, "Document retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function createDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateDocumentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const doc = await documentService.createDocument(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );
    sendCreated(res, doc, "Document created successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    const body = getValidatedBody<UpdateDocumentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const doc = await documentService.updateDocument(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      body
    );
    sendSuccess(res, doc, "Document updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await documentService.deleteDocument(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId
    );
    sendSuccess(res, { id: docId }, "Document deleted successfully.");
  } catch (error) {
    next(error);
  }
}

export async function listDocumentVersionsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const versions = await documentService.listVersions(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId
    );
    sendSuccess(res, { versions }, "Document versions retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function restoreDocumentVersionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId, versionId } =
      getValidatedParams<DocumentVersionParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const doc = await documentService.restoreVersion(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      versionId
    );
    sendSuccess(res, doc, "Document version restored successfully.");
  } catch (error) {
    next(error);
  }
}

export async function listDocumentCommentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const comments = await documentService.listComments(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId
    );
    sendSuccess(res, { comments }, "Document comments retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function createDocumentCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    const body = getValidatedBody<CreateDocumentCommentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const comment = await documentService.createComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      body
    );
    sendCreated(res, { comment }, "Document comment created successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateDocumentCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId, commentId } =
      getValidatedParams<DocumentCommentParamsDto>(req);
    const body = getValidatedBody<UpdateDocumentCommentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const comment = await documentService.updateComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      commentId,
      body
    );
    sendSuccess(res, { comment }, "Document comment updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteDocumentCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId, commentId } =
      getValidatedParams<DocumentCommentParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await documentService.deleteComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      commentId
    );
    sendSuccess(
      res,
      { id: commentId },
      "Document comment deleted successfully."
    );
  } catch (error) {
    next(error);
  }
}

export async function uploadDocumentMediaController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId } = getValidatedParams<DocumentItemParamsDto>(req);
    if (!req.file) {
      throw AppError.badRequest('A file upload in field "file" is required.');
    }

    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const media = await documentService.uploadMedia(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      req.file
    );
    sendCreated(res, { media }, "Document image uploaded successfully.");
  } catch (error) {
    next(error);
  }
}

export async function getDocumentMediaController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { docId, mediaId } = getValidatedParams<DocumentMediaParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const { media, stream } = await documentService.getMediaStream(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      docId,
      mediaId
    );

    res.setHeader("Content-Type", media.mimeType);
    res.setHeader(
      "Content-Disposition",
      buildInlineContentDisposition(media.name)
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("Content-Length", String(media.sizeBytes));

    stream.on("error", (err) => {
      if (!res.headersSent) {
        next(err);
      } else {
        res.destroy(err);
      }
    });

    stream.pipe(res);
  } catch (error) {
    next(error);
  }
}
