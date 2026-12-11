import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/utils/response.js";
import { formService } from "./form.service.js";
import type {
  CreateFormDto,
  FormItemParamsDto,
  ListFormSubmissionsQueryDto,
  ListFormsQueryDto,
  SubmitFormDto,
  UpdateFormDto,
} from "./form.validation.js";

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
