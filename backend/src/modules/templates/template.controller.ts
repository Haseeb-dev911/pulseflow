import type { Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendPaginated, sendSuccess } from "../../shared/utils/response.js";
import {
  templateService,
  type TemplateActorPermissions,
} from "./template.service.js";
import type {
  ApplyProjectTemplateDto,
  ApplyTaskTemplateDto,
  CreateProjectTemplateDto,
  CreateTaskTemplateDto,
  ListTemplatesQueryDto,
  SaveProjectAsTemplateDto,
  SaveTaskAsTemplateDto,
  UpdateProjectTemplateDto,
  UpdateTaskTemplateDto,
} from "./template.validation.js";

function extractTemplatePerms(req: Request): TemplateActorPermissions {
  const m = req.membership!;
  return {
    canManageWorkspace: hasPermission(m, "workspace:manage"),
    canViewTasks: hasPermission(m, "task:view"),
    canCreateTasks: hasPermission(m, "task:create"),
    canUpdateTasks: hasPermission(m, "task:update"),
    canDeleteTasks: hasPermission(m, "task:delete"),
    canAssignTasks: hasPermission(m, "task:assign"),
    canViewSpaces: hasPermission(m, "space:view"),
    canCreateSpaces: hasPermission(m, "space:create"),
    canUpdateSpaces: hasPermission(m, "space:update"),
    canDeleteSpaces: hasPermission(m, "space:delete"),
    canCreateFolders: hasPermission(m, "folder:create"),
    canCreateLists: hasPermission(m, "list:create"),
    canManageSettings: hasPermission(m, "settings:manage"),
  };
}

/* -------------------------------------------------------------------------- */
/* Task Templates                                                             */
/* -------------------------------------------------------------------------- */

export async function listTaskTemplatesController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId } = getValidatedParams<{ workspaceId: string }>(req);
  const query = getValidatedQuery<ListTemplatesQueryDto>(req);
  const result = await templateService.listTaskTemplates(
    workspaceId,
    req.user!.id,
    query
  );
  sendPaginated(
    res,
    result.items,
    result.meta,
    "Task templates retrieved successfully."
  );
}

export async function getTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.getTaskTemplateById(
    workspaceId,
    req.user!.id,
    templateId
  );
  sendSuccess(res, { template }, "Task template retrieved successfully.");
}

export async function createTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId } = getValidatedParams<{ workspaceId: string }>(req);
  const body = getValidatedBody<CreateTaskTemplateDto>(req);
  const perms = extractTemplatePerms(req);
  const template = await templateService.createTaskTemplate(
    workspaceId,
    req.user!.id,
    perms.canManageWorkspace,
    body
  );
  sendSuccess(res, { template }, "Task template created successfully.", 201);
}

export async function saveTaskAsTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, taskId } = getValidatedParams<{
    workspaceId: string;
    taskId: string;
  }>(req);
  const body = getValidatedBody<SaveTaskAsTemplateDto>(req);
  const perms = extractTemplatePerms(req);
  const template = await templateService.saveTaskAsTemplate(
    workspaceId,
    req.user!.id,
    perms.canManageWorkspace,
    taskId,
    body
  );
  sendSuccess(res, { template }, "Task saved as template successfully.", 201);
}

export async function updateTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const body = getValidatedBody<UpdateTaskTemplateDto>(req);
  const template = await templateService.updateTaskTemplate(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    body
  );
  sendSuccess(res, { template }, "Task template updated successfully.");
}

export async function duplicateTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.duplicateTaskTemplate(
    workspaceId,
    req.user!.id,
    templateId
  );
  sendSuccess(res, { template }, "Task template duplicated successfully.", 201);
}

export async function archiveTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.setTaskTemplateArchived(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    true
  );
  sendSuccess(res, { template }, "Task template archived successfully.");
}

export async function restoreTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.setTaskTemplateArchived(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    false
  );
  sendSuccess(res, { template }, "Task template restored successfully.");
}

export async function deleteTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  await templateService.deleteTaskTemplate(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId
  );
  sendSuccess(res, null, "Task template deleted successfully.");
}

export async function applyTaskTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const body = getValidatedBody<ApplyTaskTemplateDto>(req);
  const result = await templateService.applyTaskTemplate(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    body
  );
  sendSuccess(res, result, "Task template applied successfully.", 201);
}

/* -------------------------------------------------------------------------- */
/* Project Templates                                                          */
/* -------------------------------------------------------------------------- */

export async function listProjectTemplatesController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId } = getValidatedParams<{ workspaceId: string }>(req);
  const query = getValidatedQuery<ListTemplatesQueryDto>(req);
  const result = await templateService.listProjectTemplates(
    workspaceId,
    req.user!.id,
    query
  );
  sendPaginated(
    res,
    result.items,
    result.meta,
    "Project templates retrieved successfully."
  );
}

export async function getProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.getProjectTemplateById(
    workspaceId,
    req.user!.id,
    templateId
  );
  sendSuccess(res, { template }, "Project template retrieved successfully.");
}

export async function createProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId } = getValidatedParams<{ workspaceId: string }>(req);
  const body = getValidatedBody<CreateProjectTemplateDto>(req);
  const template = await templateService.createProjectTemplate(
    workspaceId,
    req.user!.id,
    body
  );
  sendSuccess(res, { template }, "Project template created successfully.", 201);
}

export async function saveProjectAsTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, spaceId } = getValidatedParams<{
    workspaceId: string;
    spaceId: string;
  }>(req);
  const body = getValidatedBody<SaveProjectAsTemplateDto>(req);
  const perms = extractTemplatePerms(req);
  const template = await templateService.saveProjectAsTemplate(
    workspaceId,
    req.user!.id,
    perms.canManageWorkspace,
    spaceId,
    body
  );
  sendSuccess(res, { template }, "Project saved as template successfully.", 201);
}

export async function updateProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const body = getValidatedBody<UpdateProjectTemplateDto>(req);
  const template = await templateService.updateProjectTemplate(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    body
  );
  sendSuccess(res, { template }, "Project template updated successfully.");
}

export async function duplicateProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.duplicateProjectTemplate(
    workspaceId,
    req.user!.id,
    templateId
  );
  sendSuccess(res, { template }, "Project template duplicated successfully.", 201);
}

export async function archiveProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.setProjectTemplateArchived(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    true
  );
  sendSuccess(res, { template }, "Project template archived successfully.");
}

export async function restoreProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const template = await templateService.setProjectTemplateArchived(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    false
  );
  sendSuccess(res, { template }, "Project template restored successfully.");
}

export async function deleteProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  await templateService.deleteProjectTemplate(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId
  );
  sendSuccess(res, null, "Project template deleted successfully.");
}

export async function applyProjectTemplateController(
  req: Request,
  res: Response
): Promise<void> {
  const { workspaceId, templateId } = getValidatedParams<{
    workspaceId: string;
    templateId: string;
  }>(req);
  const body = getValidatedBody<ApplyProjectTemplateDto>(req);
  const result = await templateService.applyProjectTemplate(
    workspaceId,
    req.user!.id,
    extractTemplatePerms(req),
    templateId,
    body
  );
  sendSuccess(res, result, "Project template applied successfully.", 201);
}
