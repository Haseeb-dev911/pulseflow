import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { customFieldService } from "./custom-field.service.js";
import type {
  CreateCustomFieldDto,
  ListCustomFieldsQueryDto,
  UpdateCustomFieldDto,
} from "./custom-field.validation.js";

export async function listCustomFieldsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListCustomFieldsQueryDto>(req);
    const customFields = await customFieldService.listCustomFields(
      req.workspace!.id,
      query.spaceId
    );
    sendSuccess(res, { customFields }, "Custom fields retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createCustomFieldController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateCustomFieldDto>(req);
    const customField = await customFieldService.createCustomField(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendCreated(res, { customField }, "Custom field created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateCustomFieldController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { fieldId } = getValidatedParams<{
      workspaceId: string;
      fieldId: string;
    }>(req);
    const body = getValidatedBody<UpdateCustomFieldDto>(req);
    const customField = await customFieldService.updateCustomField(
      req.workspace!.id,
      req.user!.id,
      fieldId,
      body
    );
    sendSuccess(res, { customField }, "Custom field updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteCustomFieldController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { fieldId } = getValidatedParams<{
      workspaceId: string;
      fieldId: string;
    }>(req);
    await customFieldService.deleteCustomField(
      req.workspace!.id,
      req.user!.id,
      fieldId
    );
    sendSuccess(res, null, "Custom field deleted successfully.");
  } catch (err) {
    next(err);
  }
}
