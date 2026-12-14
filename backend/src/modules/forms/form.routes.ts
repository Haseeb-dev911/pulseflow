import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  requireAnyPermission,
  requirePermission,
} from "../../middleware/authorize.js";
import {
  publicFormRateLimiter,
  uploadRateLimiter,
} from "../../middleware/rate-limit.js";
import { uploadSingleFile } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  convertSubmissionToTaskController,
  createFormController,
  deleteFormController,
  downloadFormUploadController,
  exportFormSubmissionsCsvController,
  getPublicFormController,
  listFormsController,
  listFormSubmissionsController,
  submitFormController,
  submitPublicFormController,
  updateFormController,
  uploadPublicFormFileController,
  uploadWorkspaceFormFileController,
} from "./form.controller.js";
import {
  createFormSchema,
  formItemParamsSchema,
  formSubmissionParamsSchema,
  formUploadParamsSchema,
  formWorkspaceParamsSchema,
  listFormsQuerySchema,
  listFormSubmissionsQuerySchema,
  publicFormParamsSchema,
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

formsRouter.get(
  "/:formId/submissions/export",
  authenticate,
  workspaceContext,
  requirePermission("form:view"),
  validate({ params: formItemParamsSchema }),
  exportFormSubmissionsCsvController
);

formsRouter.post(
  "/:formId/submissions/:submissionId/convert-task",
  authenticate,
  workspaceContext,
  requirePermission("form:manage"),
  validate({ params: formSubmissionParamsSchema }),
  convertSubmissionToTaskController
);

formsRouter.post(
  "/:formId/uploads",
  authenticate,
  workspaceContext,
  requireAnyPermission("form:view", "task:create"),
  uploadRateLimiter,
  validate({ params: formItemParamsSchema }),
  uploadSingleFile,
  uploadWorkspaceFormFileController
);

formsRouter.get(
  "/:formId/uploads/:uploadId",
  authenticate,
  workspaceContext,
  requirePermission("form:view"),
  validate({ params: formUploadParamsSchema }),
  downloadFormUploadController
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

// Public unauthenticated form intake routes (rate-limited + published/active guarded)
export const publicFormsRouter = Router();

publicFormsRouter.get(
  "/:slugOrId",
  publicFormRateLimiter,
  validate({ params: publicFormParamsSchema }),
  getPublicFormController
);

publicFormsRouter.post(
  "/:slugOrId/uploads",
  publicFormRateLimiter,
  uploadRateLimiter,
  validate({ params: publicFormParamsSchema }),
  uploadSingleFile,
  uploadPublicFormFileController
);

publicFormsRouter.post(
  "/:slugOrId/submit",
  publicFormRateLimiter,
  validate({
    params: publicFormParamsSchema,
    body: submitFormSchema,
  }),
  submitPublicFormController
);
