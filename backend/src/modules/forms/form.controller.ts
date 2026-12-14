import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/utils/response.js";
import { formService } from "./form.service.js";
import type {
  CreateFormDto,
  FormItemParamsDto,
  FormSubmissionParamsDto,
  FormUploadParamsDto,
  ListFormSubmissionsQueryDto,
  ListFormsQueryDto,
  PublicFormParamsDto,
  SubmitFormDto,
  UpdateFormDto,
} from "./form.validation.js";

function buildSafeContentDisposition(filename: string): string {
  const asciiFallback =
    filename
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\;/\r\n]/g, "_")
      .trim() || "attachment";
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function listFormsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListFormsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const forms = await formService.listForms(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );
    sendSuccess(res, forms, "Forms retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function createFormController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateFormDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const form = await formService.createForm(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );
    sendCreated(res, form, "Form created successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateFormController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId } = getValidatedParams<FormItemParamsDto>(req);
    const body = getValidatedBody<UpdateFormDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const form = await formService.updateForm(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId,
      body
    );
    sendSuccess(res, form, "Form updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteFormController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId } = getValidatedParams<FormItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await formService.deleteForm(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId
    );
    sendSuccess(res, { id: formId }, "Form deleted successfully.");
  } catch (error) {
    next(error);
  }
}

export async function listFormSubmissionsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId } = getValidatedParams<FormItemParamsDto>(req);
    const query = getValidatedQuery<ListFormSubmissionsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const result = await formService.listSubmissions(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId,
      query
    );
    sendPaginated(
      res,
      result.items,
      result.meta,
      "Form submissions retrieved successfully."
    );
  } catch (error) {
    next(error);
  }
}

export async function exportFormSubmissionsCsvController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId } = getValidatedParams<FormItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const { filename, csv } = await formService.exportSubmissionsCsv(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      buildSafeContentDisposition(filename)
    );
    res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}

export async function submitFormController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId } = getValidatedParams<FormItemParamsDto>(req);
    const body = getValidatedBody<SubmitFormDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const result = await formService.submitForm(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId,
      body
    );
    sendCreated(res, result, "Form submitted successfully.");
  } catch (error) {
    next(error);
  }
}

export async function convertSubmissionToTaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId, submissionId } =
      getValidatedParams<FormSubmissionParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const result = await formService.convertSubmissionToTask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId,
      submissionId
    );
    sendCreated(res, result, "Submission converted to task successfully.");
  } catch (error) {
    next(error);
  }
}

export async function uploadWorkspaceFormFileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId } = getValidatedParams<FormItemParamsDto>(req);
    if (!req.file) {
      throw AppError.badRequest('A file upload in field "file" is required.');
    }
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const upload = await formService.uploadWorkspaceFormFile(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId,
      req.file
    );
    sendCreated(res, { upload }, "Form file uploaded successfully.");
  } catch (error) {
    next(error);
  }
}

export async function downloadFormUploadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { formId, uploadId } = getValidatedParams<FormUploadParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const { upload, stream } = await formService.getFormUploadStream(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      formId,
      uploadId
    );

    res.setHeader("Content-Type", upload.mimeType);
    res.setHeader(
      "Content-Disposition",
      buildSafeContentDisposition(upload.name)
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Length", String(upload.sizeBytes));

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

// ---- Public unauthenticated endpoints ----

export async function getPublicFormController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { slugOrId } = getValidatedParams<PublicFormParamsDto>(req);
    const form = await formService.getPublicForm(slugOrId);
    sendSuccess(res, { form }, "Public form retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function uploadPublicFormFileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { slugOrId } = getValidatedParams<PublicFormParamsDto>(req);
    if (!req.file) {
      throw AppError.badRequest('A file upload in field "file" is required.');
    }
    const upload = await formService.uploadPublicFormFile(slugOrId, req.file);
    sendCreated(res, { upload }, "File uploaded successfully.");
  } catch (error) {
    next(error);
  }
}

export async function submitPublicFormController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { slugOrId } = getValidatedParams<PublicFormParamsDto>(req);
    const body = getValidatedBody<SubmitFormDto>(req);
    const result = await formService.submitPublicForm(slugOrId, body);
    sendCreated(res, result, "Form submitted successfully.");
  } catch (error) {
    next(error);
  }
}
