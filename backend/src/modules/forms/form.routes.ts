import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  requireAnyPermission,
  requirePermission,
} from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createFormController,
  deleteFormController,
  listFormSubmissionsController,
  listFormsController,
  submitFormController,
  updateFormController,
} from "./form.controller.js";
import {
  createFormSchema,
  formItemParamsSchema,
  formWorkspaceParamsSchema,
  listFormSubmissionsQuerySchema,
  listFormsQuerySchema,
  submitFormSchema,
  updateFormSchema,
} from "./form.validation.js";

export const formsRouter = Router({ mergeParams: true });

formsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("form:view"),
  validate({
    params: formWorkspaceParamsSchema,
    query: listFormsQuerySchema,
  }),
  listFormsController
);

formsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("form:manage"),
  validate({
    params: formWorkspaceParamsSchema,
    body: createFormSchema,
  }),
  createFormController
);

formsRouter.patch(
  "/:formId",
  authenticate,
  workspaceContext,
  requirePermission("form:manage"),
  validate({
    params: formItemParamsSchema,
    body: updateFormSchema,
  }),
  updateFormController
);

formsRouter.delete(
  "/:formId",
  authenticate,
  workspaceContext,
  requirePermission("form:manage"),
  validate({ params: formItemParamsSchema }),
  deleteFormController
);

formsRouter.get(
  "/:formId/submissions",
  authenticate,
  workspaceContext,
  requirePermission("form:view"),
  validate({
    params: formItemParamsSchema,
    query: listFormSubmissionsQuerySchema,
  }),
  listFormSubmissionsController
);

formsRouter.post(
  "/:formId/submit",
  authenticate,
  workspaceContext,
  requireAnyPermission("form:view", "task:create"),
  validate({
    params: formItemParamsSchema,
    body: submitFormSchema,
  }),
  submitFormController
);
