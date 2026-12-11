import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { documentService } from "./document.service.js";
import type {
  CreateDocumentDto,
  DocumentItemParamsDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
} from "./document.validation.js";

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
