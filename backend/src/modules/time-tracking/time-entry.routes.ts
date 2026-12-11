import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createManualTimeEntryController,
  deleteTimeEntryController,
  getActiveTimerController,
  getTeamWorkloadController,
  listTimeEntriesController,
  startTimerController,
  stopTimerController,
  updateTimeEntryController,
} from "./time-entry.controller.js";
import {
  createManualTimeEntrySchema,
  listTimeEntriesQuerySchema,
  startTimerSchema,
  timeEntryItemParamsSchema,
  timeEntryWorkspaceParamsSchema,
  updateTimeEntrySchema,
} from "./time-entry.validation.js";

export const timeEntriesRouter = Router({ mergeParams: true });

timeEntriesRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({
    params: timeEntryWorkspaceParamsSchema,
    query: listTimeEntriesQuerySchema,
  }),
  listTimeEntriesController
);

timeEntriesRouter.get(
  "/active",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({ params: timeEntryWorkspaceParamsSchema }),
  getActiveTimerController
);

timeEntriesRouter.get(
  "/workload",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({ params: timeEntryWorkspaceParamsSchema }),
  getTeamWorkloadController
);

timeEntriesRouter.post(
  "/start",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({
    params: timeEntryWorkspaceParamsSchema,
    body: startTimerSchema,
  }),
  startTimerController
);

timeEntriesRouter.post(
  "/:entryId/stop",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({ params: timeEntryItemParamsSchema }),
  stopTimerController
);

timeEntriesRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({
    params: timeEntryWorkspaceParamsSchema,
    body: createManualTimeEntrySchema,
  }),
  createManualTimeEntryController
);

timeEntriesRouter.patch(
  "/:entryId",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({
    params: timeEntryItemParamsSchema,
    body: updateTimeEntrySchema,
  }),
  updateTimeEntryController
);

timeEntriesRouter.delete(
  "/:entryId",
  authenticate,
  workspaceContext,
  requirePermission("time:track"),
  validate({ params: timeEntryItemParamsSchema }),
  deleteTimeEntryController
);
