import { Router, type Request, type Response } from "express";
import { getDatabaseStatus } from "../config/db.js";
import { env } from "../config/env.js";
import { getCacheProvider } from "../infrastructure/cache/index.js";
import { registerTenantResolvers } from "../shared/context/tenant-resolver.js";
import { sendSuccess } from "../shared/utils/response.js";
import { activityLogsRouter } from "./activity-logs/activity-log.routes.js";
import { recordActivity } from "./activity-logs/activity-log.service.js";
import {
  automationsRouter,
  cleanupWorkspaceAutomations,
  initAutomationModule,
} from "./automations/automation.module.js";
import { AttachmentModel } from "./attachments/attachment.model.js";
import {
  taskAttachmentsRouter,
  workspaceAttachmentsRouter,
} from "./attachments/attachment.routes.js";
import { authRouter } from "./auth/auth.routes.js";
import { ChatMessageModel } from "./chat/chat-message.model.js";
import { ChatRoomModel } from "./chat/chat-room.model.js";
import { chatRouter } from "./chat/chat.routes.js";
import { CommentModel } from "./comments/comment.model.js";
import {
  taskCommentsRouter,
  workspaceCommentsRouter,
} from "./comments/comment.routes.js";
import { commentService } from "./comments/comment.service.js";
import { toCustomFieldDto } from "./custom-fields/custom-field.model.js";
import { customFieldRepository } from "./custom-fields/custom-field.repository.js";
import { customFieldsRouter } from "./custom-fields/custom-field.routes.js";
import { toCustomStatusDto } from "./custom-statuses/custom-status.model.js";
import { customStatusRepository } from "./custom-statuses/custom-status.repository.js";
import { customStatusesRouter } from "./custom-statuses/custom-status.routes.js";
import { createDefaultStatusesForWorkspace } from "./custom-statuses/custom-status.service.js";
import { toDashboardDto } from "./dashboards/dashboard.model.js";
import { dashboardRepository } from "./dashboards/dashboard.repository.js";
import { dashboardsRouter } from "./dashboards/dashboard.routes.js";
import { toDocumentDto } from "./documents/document.model.js";
import { documentRepository } from "./documents/document.repository.js";
import { documentsRouter } from "./documents/document.routes.js";
import { toFolderDto } from "./folders/folder.model.js";
import { folderRepository } from "./folders/folder.repository.js";
import { foldersRouter } from "./folders/folder.routes.js";
import { toFormDto } from "./forms/form.model.js";
import { formRepository } from "./forms/form.repository.js";
import { formsRouter, publicFormsRouter } from "./forms/form.routes.js";
import { toGoalDto } from "./goals/goal.model.js";
import { goalRepository } from "./goals/goal.repository.js";
import { goalsRouter } from "./goals/goal.routes.js";
import {
  userInvitationsRouter,
  workspaceInvitationsRouter,
} from "./invitations/invitation.routes.js";
import { toListDto } from "./lists/list.model.js";
import { listRepository } from "./lists/list.repository.js";
import { listsRouter } from "./lists/list.routes.js";
import { toMembershipContextData } from "./memberships/membership.model.js";
import { membershipRepository } from "./memberships/membership.repository.js";
import { membersRouter } from "./memberships/membership.routes.js";
import { memberTagRepository } from "./member-tags/member-tag.repository.js";
import { memberTagsRouter } from "./member-tags/member-tag.routes.js";
import { toNotificationDto } from "./notifications/notification.model.js";
import { notificationRepository } from "./notifications/notification.repository.js";
import { notificationsRouter } from "./notifications/notification.routes.js";
import {
  createNotification,
  markInvitationNotificationsRead,
} from "./notifications/notification.service.js";
import {
  RagChunkModel,
  guestRagRouter,
  ragRouter,
  ragVectorRepository,
} from "../rag/index.js";
import { searchRouter } from "./search/search.routes.js";
import { toRecurringTaskSeriesDto } from "./recurring-tasks/recurring-series.model.js";
import { recurringSeriesRepository } from "./recurring-tasks/recurring-series.repository.js";
import { recurringTasksRouter } from "./recurring-tasks/recurring-tasks.routes.js";
import { toSpaceDto } from "./spaces/space.model.js";
import { spaceRepository } from "./spaces/space.repository.js";
import { spacesRouter } from "./spaces/space.routes.js";
import {
  canAccessSpace,
  cleanupMemberFromSpaces,
} from "./spaces/space.service.js";
import { SubtaskModel } from "./subtasks/subtask.model.js";
import { subtasksRouter } from "./subtasks/subtask.routes.js";
import { TaskDependencyModel } from "./tasks/task-dependency.model.js";
import { TaskModel } from "./tasks/task.model.js";
import { tasksRouter } from "./tasks/task.routes.js";
import { taskService } from "./tasks/task.service.js";
import { TeamModel } from "./teams/team.model.js";
import { teamsRouter } from "./teams/team.routes.js";
import { templateRepository } from "./templates/template.repository.js";
import { templatesRouter } from "./templates/template.routes.js";
import { TimeEntryModel } from "./time-tracking/time-entry.model.js";
import { timeEntriesRouter } from "./time-tracking/time-entry.routes.js";
import { toAuthenticatedUser } from "./users/user.model.js";
import { userRepository } from "./users/user.repository.js";
import { usersRouter } from "./users/user.routes.js";
import { registerWorkspaceHooks } from "./workspaces/workspace-hooks.port.js";
import { toWorkspaceContextData } from "./workspaces/workspace.model.js";
import { whiteboardRepository } from "./whiteboards/whiteboard.repository.js";
import { whiteboardsRouter } from "./whiteboards/whiteboard.routes.js";
import { workspaceRepository } from "./workspaces/workspace.repository.js";
import { workspacesRouter } from "./workspaces/workspace.routes.js";

let initialized = false;

export function ensureModulesInitialized(): void {
  if (initialized) return;

  registerTenantResolvers({
    async findUserById(userId: string) {
      const user = await userRepository.findById(userId);
      return user ? toAuthenticatedUser(user) : null;
    },
    async findWorkspaceById(workspaceId: string) {
      const workspace = await workspaceRepository.findById(workspaceId);
      return workspace ? toWorkspaceContextData(workspace) : null;
    },
    async findActiveMembership(workspaceId: string, userId: string) {
      const membership = await membershipRepository.findActiveMembership(
        workspaceId,
        userId
      );
      return membership ? toMembershipContextData(membership) : null;
    },
  });

  registerWorkspaceHooks({
    async bootstrapWorkspaceDefaults({
      workspaceId,
      ownerId,
      initialSpace,
      initialList,
      session,
    }) {
      const statuses = await createDefaultStatusesForWorkspace(
        workspaceId,
        session
      );
      const defaultStatusIds = statuses.map((s) => s._id.toString());

      const rawSpaceName = initialSpace?.name?.trim();
      const spaceName =
        rawSpaceName && rawSpaceName.length >= 2 ? rawSpaceName : "General";

      const defaultSpace = await spaceRepository.create(
        {
          workspaceId,
          name: spaceName,
          description: "Default workspace space",
          color: initialSpace?.color ?? "#6366F1",
          icon: initialSpace?.icon ?? "Layers",
          isPrivate: false,
          memberIds: [ownerId],
          defaultView: "LIST",
          statusIds: defaultStatusIds,
          order: 0,
          createdById: ownerId,
        },
        session
      );

      const rawListName = initialList?.name?.trim();
      const listName =
        rawListName && rawListName.length >= 2
          ? rawListName
          : "Getting Started";

      const defaultList = await listRepository.create(
        {
          workspaceId,
          spaceId: defaultSpace._id.toString(),
          folderId: null,
          name: listName,
          description: "Starter task list",
          defaultView: "LIST",
          statusIds: defaultStatusIds,
          order: 0,
          createdById: ownerId,
        },
        session
      );

      return {
        defaultStatusIds,
        defaultSpaceId: defaultSpace._id.toString(),
        defaultListId: defaultList._id.toString(),
      };
    },

    async getWorkspaceSnapshotData({
      workspaceId,
      userId,
      canManageWorkspace,
    }) {
      const allSpaces = await spaceRepository.findAllInWorkspace(workspaceId);
      const visibleSpaces = allSpaces.filter((space) =>
        canAccessSpace(space, userId, canManageWorkspace)
      );
      const visibleSpaceIds = visibleSpaces.map((s) => s._id.toString());
      const visibleSpaceSet = new Set(visibleSpaceIds);
      const userTeams = await TeamModel.find(
        { workspaceId, $or: [{ leadId: userId }, { memberIds: userId }] },
        { _id: 1 }
      )
        .lean()
        .exec();
      const userTeamIds = userTeams.map((t) => t._id.toString());

      const [
        folderDocs,
        listDocs,
        taskDocs,
        allStatusDocs,
        allCustomFieldDocs,
        notificationDocs,
        docRecords,
        goalDocs,
        formDocs,
        dashboardDocs,
        recentComments,
        recurringSeriesDocs,
      ] = await Promise.all([
        folderRepository.findBySpaceIds(workspaceId, visibleSpaceIds),
        listRepository.findBySpaceIds(workspaceId, visibleSpaceIds),
        visibleSpaceIds.length > 0
          ? TaskModel.find({
              workspaceId,
              $or: [
                { spaceId: { $in: visibleSpaceIds } },
                { assigneeIds: userId },
                { reporterId: userId },
              ],
            })
              .sort({ order: 1, createdAt: -1 })
              .exec()
          : TaskModel.find({
              workspaceId,
              $or: [{ assigneeIds: userId }, { reporterId: userId }],
            })
              .sort({ order: 1, createdAt: -1 })
              .exec(),
        customStatusRepository.findAllInWorkspace(workspaceId),
        customFieldRepository.findAllInWorkspace(workspaceId),
        notificationRepository.listRecentForRecipient(workspaceId, userId, 50),
        documentRepository.findVisibleInWorkspace(
          workspaceId,
          userId,
          canManageWorkspace,
          visibleSpaceIds
        ),
        goalRepository.findVisibleInWorkspace(
          workspaceId,
          userId,
          canManageWorkspace,
          visibleSpaceIds,
          userTeamIds
        ),
        formRepository.findVisibleInWorkspace(workspaceId, visibleSpaceIds),
        dashboardRepository.findVisibleForUser(workspaceId, userId),
        commentService.listRecentWorkspaceComments(
          workspaceId,
          userId,
          canManageWorkspace,
          20
        ),
        recurringSeriesRepository.listVisibleInWorkspace(
          workspaceId,
          visibleSpaceIds,
          userId,
          canManageWorkspace,
          { includeArchived: false }
        ),
      ]);

      const hydratedTasks = await taskService.hydrateTasks(workspaceId, taskDocs);

      const filteredStatuses = allStatusDocs.filter(
        (s) => !s.spaceId || visibleSpaceSet.has(s.spaceId.toString())
      );
      const filteredCustomFields = allCustomFieldDocs.filter(
        (f) => !f.spaceId || visibleSpaceSet.has(f.spaceId.toString())
      );

      return {
        spaces: visibleSpaces.map((s) => toSpaceDto(s)),
        folders: folderDocs.map((f) => toFolderDto(f)),
        lists: listDocs.map((l) => toListDto(l)),
        tasks: hydratedTasks,
        statuses: filteredStatuses.map((s) => toCustomStatusDto(s)),
        customFields: filteredCustomFields.map((f) => toCustomFieldDto(f)),
        notifications: notificationDocs.map((n) => toNotificationDto(n)),
        docs: docRecords.map((d) => toDocumentDto(d)),
        goals: goalDocs.map((g) => toGoalDto(g)),
        forms: formDocs.map((f) => toFormDto(f)),
        dashboards: dashboardDocs.map((d) => toDashboardDto(d)),
        recentComments,
        recurringSeries: recurringSeriesDocs.map((r) =>
          toRecurringTaskSeriesDto(r)
        ),
      };
    },

    recordActivity,
    createNotification,
    markInvitationNotificationsRead,
    cleanupMemberFromSpaces,

    async cleanupWorkspaceResources({ workspaceId, session }) {
      const opts = session ? { session } : undefined;
      await Promise.all([
        SubtaskModel.deleteMany({ workspaceId }, opts).exec(),
        TaskDependencyModel.deleteMany({ workspaceId }, opts).exec(),
        CommentModel.deleteMany({ workspaceId }, opts).exec(),
        AttachmentModel.deleteMany({ workspaceId }, opts).exec(),
        TimeEntryModel.deleteMany({ workspaceId }, opts).exec(),
        ChatMessageModel.deleteMany({ workspaceId }, opts).exec(),
        ChatRoomModel.deleteMany({ workspaceId }, opts).exec(),
        TaskModel.deleteMany({ workspaceId }, opts).exec(),
        listRepository.deleteAllInWorkspace(workspaceId, session),
        folderRepository.deleteAllInWorkspace(workspaceId, session),
        spaceRepository.deleteAllInWorkspace(workspaceId, session),
        customStatusRepository.deleteAllInWorkspace(workspaceId, session),
        customFieldRepository.deleteAllInWorkspace(workspaceId, session),
        notificationRepository.deleteAllInWorkspace(workspaceId, session),
        dashboardRepository.deleteAllInWorkspace(workspaceId, session),
        documentRepository.deleteAllInWorkspace(workspaceId, session),
        goalRepository.deleteAllInWorkspace(workspaceId, session),
        formRepository.deleteAllInWorkspace(workspaceId, session),
        whiteboardRepository.deleteAllInWorkspace(workspaceId, session),
        memberTagRepository.deleteAllInWorkspace(workspaceId, session),
        recurringSeriesRepository.deleteAllInWorkspace(workspaceId, session),
        templateRepository.deleteAllInWorkspace(workspaceId, session),
        cleanupWorkspaceAutomations(workspaceId),
        ragVectorRepository.deleteByWorkspace(workspaceId),
        TeamModel.deleteMany({ workspaceId }, opts).exec(),
      ]);
    },
  });

  initAutomationModule();
  initialized = true;
}

ensureModulesInitialized();

export const apiV1Router = Router();

apiV1Router.get("/health", async (_req: Request, res: Response) => {
  const cacheHealthy = await getCacheProvider().ping();
  sendSuccess(
    res,
    {
      service: "pulseflow-backend",
      environment: env.NODE_ENV,
      uptimeSeconds: Math.floor(process.uptime()),
      database: getDatabaseStatus(),
      cache: cacheHealthy ? "connected" : "degraded",
    },
    "Health check passed."
  );
});

apiV1Router.use("/auth", authRouter);
apiV1Router.use("/users", usersRouter);
apiV1Router.use("/invitations", userInvitationsRouter);
apiV1Router.use("/workspaces", workspacesRouter);
apiV1Router.use("/workspaces/:workspaceId/members", membersRouter);
apiV1Router.use("/workspaces/:workspaceId/member-tags", memberTagsRouter);
apiV1Router.use("/workspaces/:workspaceId/invitations", workspaceInvitationsRouter);
apiV1Router.use("/workspaces/:workspaceId/teams", teamsRouter);
apiV1Router.use("/workspaces/:workspaceId/spaces", spacesRouter);
apiV1Router.use(
  "/workspaces/:workspaceId/spaces/:spaceId/folders",
  foldersRouter
);
apiV1Router.use("/workspaces/:workspaceId/folders", foldersRouter);
apiV1Router.use("/workspaces/:workspaceId/lists", listsRouter);
apiV1Router.use("/workspaces/:workspaceId/statuses", customStatusesRouter);
apiV1Router.use("/workspaces/:workspaceId/custom-fields", customFieldsRouter);
apiV1Router.use("/workspaces/:workspaceId/tasks", tasksRouter);
apiV1Router.use(
  "/workspaces/:workspaceId/recurring-tasks",
  recurringTasksRouter
);
apiV1Router.use("/workspaces/:workspaceId/templates", templatesRouter);
apiV1Router.use(
  "/workspaces/:workspaceId/tasks/:taskId/subtasks",
  subtasksRouter
);
apiV1Router.use("/workspaces/:workspaceId/comments", workspaceCommentsRouter);
apiV1Router.use(
  "/workspaces/:workspaceId/tasks/:taskId/comments",
  taskCommentsRouter
);
apiV1Router.use(
  "/workspaces/:workspaceId/tasks/:taskId/attachments",
  taskAttachmentsRouter
);
apiV1Router.use(
  "/workspaces/:workspaceId/attachments",
  workspaceAttachmentsRouter
);
apiV1Router.use("/workspaces/:workspaceId/time-entries", timeEntriesRouter);
apiV1Router.use("/workspaces/:workspaceId/chat", chatRouter);
apiV1Router.use("/workspaces/:workspaceId/notifications", notificationsRouter);
apiV1Router.use("/workspaces/:workspaceId/activity-logs", activityLogsRouter);
apiV1Router.use("/workspaces/:workspaceId/dashboards", dashboardsRouter);
apiV1Router.use("/workspaces/:workspaceId/documents", documentsRouter);
apiV1Router.use("/workspaces/:workspaceId/goals", goalsRouter);
apiV1Router.use("/workspaces/:workspaceId/forms", formsRouter);
apiV1Router.use("/public/forms", publicFormsRouter);
apiV1Router.use("/workspaces/:workspaceId/whiteboards", whiteboardsRouter);
apiV1Router.use("/workspaces/:workspaceId/automations", automationsRouter);
apiV1Router.use("/workspaces/:workspaceId/search", searchRouter);
apiV1Router.use("/ai", guestRagRouter);
apiV1Router.use("/workspaces/:workspaceId/ai", ragRouter);

// Keep Mongoose model referenced so indexes are registered during app bootstrap.
void RagChunkModel;

export default apiV1Router;
