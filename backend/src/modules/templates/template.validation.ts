import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { CUSTOM_FIELD_TYPES } from "../custom-fields/custom-field.model.js";
import { STATUS_CATEGORIES } from "../custom-statuses/custom-status.model.js";
import { VIEW_TYPES } from "../spaces/space.model.js";
import { TASK_PRIORITIES } from "../tasks/task.model.js";
import { TEMPLATE_VISIBILITIES } from "./template.model.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");
const dateInputSchema = z.coerce.date();

/* -------------------------------------------------------------------------- */
/* Params & Shared Query                                                      */
/* -------------------------------------------------------------------------- */

export const templateWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const taskTemplateParamsSchema = z.object({
  workspaceId: objectIdSchema,
  templateId: objectIdSchema,
});

export const saveFromTaskParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

export const projectTemplateParamsSchema = z.object({
  workspaceId: objectIdSchema,
  templateId: objectIdSchema,
});

export const saveFromSpaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema,
});

export const listTemplatesQuerySchema = z.object({
  search: z.string().trim().min(1).max(200).optional(),
  visibility: z.enum(TEMPLATE_VISIBILITIES).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  isArchived: booleanStringSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sort: z
    .enum([
      "updatedAt",
      "-updatedAt",
      "createdAt",
      "-createdAt",
      "name",
      "-name",
      "usageCount",
      "-usageCount",
    ])
    .optional(),
});

/* -------------------------------------------------------------------------- */
/* Sub-schemas                                                                */
/* -------------------------------------------------------------------------- */

const fieldOptionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(64),
    color: z.string().trim().regex(hexColorRegex, "Invalid hex color."),
  })
  .strict();

const templateSubtaskNodeSchema = z
  .object({
    key: z.string().trim().min(1).max(64),
    parentKey: z.string().trim().min(1).max(64).nullable().optional(),
    title: z.string().trim().min(1).max(200),
    completed: z.boolean().optional().default(false),
    assigneeId: objectIdSchema.nullable().optional(),
    dueOffsetDays: z.number().int().min(-365).max(3650).nullable().optional(),
    order: z.number().int().min(0).optional().default(0),
  })
  .strict();

const templateChecklistItemSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    completed: z.boolean().optional().default(false),
    order: z.number().int().min(0).optional().default(0),
  })
  .strict();

const taskTemplateCustomFieldEntrySchema = z
  .object({
    fieldId: objectIdSchema.nullable().optional(),
    name: z.string().trim().min(1).max(64),
    type: z.enum(CUSTOM_FIELD_TYPES),
    required: z.boolean().optional().default(false),
    options: z.array(fieldOptionSchema).max(50).optional().default([]),
    value: z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]).default(null),
  })
  .strict();

const templateAttachmentRefSchema = z
  .object({
    sourceAttachmentId: objectIdSchema.nullable().optional(),
    name: z.string().trim().min(1).max(255),
    mimeType: z.string().trim().min(1).max(150),
    sizeBytes: z.number().int().min(1),
    storageProvider: z.enum(["LOCAL", "CLOUDINARY"]).optional().default("LOCAL"),
    url: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const taskTemplatePayloadSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Default task title is required.")
      .max(200, "Task title cannot exceed 200 characters."),
    description: z.string().max(20000).optional().default(""),
    priority: z.enum(TASK_PRIORITIES).optional().default("NORMAL"),
    statusId: objectIdSchema.nullable().optional(),
    statusCategory: z.enum(STATUS_CATEGORIES).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(25).optional().default([]),
    estimatedMinutes: z.number().min(0).nullable().optional(),
    storyPoints: z.number().min(0).nullable().optional(),
    startOffsetDays: z.number().int().min(-365).max(3650).nullable().optional(),
    dueOffsetDays: z.number().int().min(-365).max(3650).nullable().optional(),
    assigneeIds: z.array(objectIdSchema).max(25).optional().default([]),
    watcherIds: z.array(objectIdSchema).max(50).optional().default([]),
    subtasks: z.array(templateSubtaskNodeSchema).max(100).optional().default([]),
    checklistItems: z.array(templateChecklistItemSchema).max(50).optional().default([]),
    customFields: z.array(taskTemplateCustomFieldEntrySchema).max(50).optional().default([]),
    dependencyTaskIds: z.array(objectIdSchema).max(25).optional().default([]),
    attachments: z.array(templateAttachmentRefSchema).max(25).optional().default([]),
  })
  .strict();

/* -------------------------------------------------------------------------- */
/* Task Template Request Schemas                                              */
/* -------------------------------------------------------------------------- */

export const createTaskTemplateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Template name must be at least 2 characters.")
      .max(120, "Template name cannot exceed 120 characters."),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.string().trim().min(1).max(60).optional().default("General"),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional().default("WORKSPACE"),
    template: taskTemplatePayloadSchema,
  })
  .strict();

export const updateTaskTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional(),
    template: taskTemplatePayloadSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const saveTaskAsTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.string().trim().min(1).max(60).optional().default("General"),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional().default("WORKSPACE"),
    includeDescription: z.boolean().optional().default(true),
    includeSubtasks: z.boolean().optional().default(true),
    includeChecklists: z.boolean().optional().default(true),
    includeCustomFields: z.boolean().optional().default(true),
    includeEstimatedMinutes: z.boolean().optional().default(true),
    includeAssignees: z.boolean().optional().default(false),
    includeDependencies: z.boolean().optional().default(false),
    includeAttachments: z.boolean().optional().default(true),
    includeTags: z.boolean().optional().default(true),
  })
  .strict();

export const applyTaskTemplateSchema = z
  .object({
    listId: objectIdSchema,
    titleOverride: z.string().trim().min(1).max(200).optional(),
    statusIdOverride: objectIdSchema.optional(),
    anchorDate: dateInputSchema.optional(),
    startDate: dateInputSchema.optional(),
    dueDate: dateInputSchema.optional(),
    includeDescription: z.boolean().optional().default(true),
    includeSubtasks: z.boolean().optional().default(true),
    includeChecklists: z.boolean().optional().default(true),
    includeCustomFields: z.boolean().optional().default(true),
    includeEstimatedMinutes: z.boolean().optional().default(true),
    includeAssignees: z.boolean().optional().default(true),
    includeDependencies: z.boolean().optional().default(true),
    includeAttachments: z.boolean().optional().default(true),
    includeTags: z.boolean().optional().default(true),
  })
  .strict();

/* -------------------------------------------------------------------------- */
/* Project Template Request Schemas                                           */
/* -------------------------------------------------------------------------- */

const projectStatusSchema = z
  .object({
    key: z.string().trim().min(1).max(64),
    name: z.string().trim().min(1).max(40),
    color: z.string().trim().regex(hexColorRegex, "Invalid status hex color."),
    category: z.enum(STATUS_CATEGORIES),
    order: z.number().int().min(0).optional().default(0),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

const projectFieldSchema = z
  .object({
    key: z.string().trim().min(1).max(64),
    name: z.string().trim().min(1).max(64),
    type: z.enum(CUSTOM_FIELD_TYPES),
    description: z.string().trim().max(500).optional(),
    required: z.boolean().optional().default(false),
    options: z.array(fieldOptionSchema).max(50).optional().default([]),
  })
  .strict();

const projectFolderSchema = z
  .object({
    key: z.string().trim().min(1).max(64),
    name: z.string().trim().min(2).max(64),
    description: z.string().trim().max(500).optional(),
    color: z.string().trim().regex(hexColorRegex).optional().default("#6366F1"),
    isCollapsed: z.boolean().optional().default(false),
    order: z.number().int().min(0).optional().default(0),
  })
  .strict();

const projectListSchema = z
  .object({
    key: z.string().trim().min(1).max(64),
    folderKey: z.string().trim().min(1).max(64).nullable().optional(),
    name: z.string().trim().min(2).max(64),
    description: z.string().trim().max(500).optional(),
    color: z.string().trim().regex(hexColorRegex).optional(),
    defaultView: z.enum(VIEW_TYPES).optional().default("LIST"),
    enabledViews: z
      .array(z.enum(VIEW_TYPES))
      .min(1)
      .max(5)
      .optional()
      .default(["LIST", "BOARD", "CALENDAR", "TIMELINE"]),
    statusKeys: z.array(z.string().trim().min(1).max(64)).max(25).optional().default([]),
    order: z.number().int().min(0).optional().default(0),
  })
  .strict();

const projectTaskSchema = z
  .object({
    key: z.string().trim().min(1).max(64),
    listKey: z.string().trim().min(1).max(64),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000).optional().default(""),
    priority: z.enum(TASK_PRIORITIES).optional().default("NORMAL"),
    statusKey: z.string().trim().min(1).max(64).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(25).optional().default([]),
    estimatedMinutes: z.number().min(0).nullable().optional(),
    storyPoints: z.number().min(0).nullable().optional(),
    startOffsetDays: z.number().int().min(-365).max(3650).nullable().optional(),
    dueOffsetDays: z.number().int().min(-365).max(3650).nullable().optional(),
    assigneeIds: z.array(objectIdSchema).max(25).optional().default([]),
    order: z.number().int().min(0).optional().default(0),
    subtasks: z.array(templateSubtaskNodeSchema).max(50).optional().default([]),
    checklistItems: z.array(templateChecklistItemSchema).max(50).optional().default([]),
    customFieldValues: z
      .array(
        z
          .object({
            fieldKey: z.string().trim().min(1).max(64),
            value: z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]),
          })
          .strict()
      )
      .max(50)
      .optional()
      .default([]),
    dependsOnTaskKeys: z
      .array(z.string().trim().min(1).max(64))
      .max(25)
      .optional()
      .default([]),
  })
  .strict();

const projectSpaceConfigSchema = z
  .object({
    name: z.string().trim().min(2).max(64),
    description: z.string().trim().max(500).optional().default(""),
    color: z.string().trim().regex(hexColorRegex).optional().default("#6366F1"),
    icon: z.string().trim().min(1).max(64).optional().default("Layers"),
    defaultView: z.enum(VIEW_TYPES).optional().default("LIST"),
    enabledViews: z
      .array(z.enum(VIEW_TYPES))
      .min(1)
      .max(5)
      .optional()
      .default(["LIST", "BOARD", "CALENDAR", "TIMELINE"]),
  })
  .strict();

export const createProjectTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.string().trim().min(1).max(60).optional().default("General"),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional().default("WORKSPACE"),
    spaceConfig: projectSpaceConfigSchema,
    customStatuses: z.array(projectStatusSchema).max(25).optional().default([]),
    customFields: z.array(projectFieldSchema).max(50).optional().default([]),
    folders: z.array(projectFolderSchema).max(50).optional().default([]),
    lists: z.array(projectListSchema).max(100).optional().default([]),
    tasks: z.array(projectTaskSchema).max(300).optional().default([]),
  })
  .strict();

export const updateProjectTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional(),
    spaceConfig: projectSpaceConfigSchema.optional(),
    customStatuses: z.array(projectStatusSchema).max(25).optional(),
    customFields: z.array(projectFieldSchema).max(50).optional(),
    folders: z.array(projectFolderSchema).max(50).optional(),
    lists: z.array(projectListSchema).max(100).optional(),
    tasks: z.array(projectTaskSchema).max(300).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const saveProjectAsTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.string().trim().min(1).max(60).optional().default("General"),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional().default("WORKSPACE"),
    includeFolders: z.boolean().optional().default(true),
    includeLists: z.boolean().optional().default(true),
    includeTasks: z.boolean().optional().default(true),
    includeSubtasks: z.boolean().optional().default(true),
    includeChecklists: z.boolean().optional().default(true),
    includeDependencies: z.boolean().optional().default(true),
    includeCustomStatuses: z.boolean().optional().default(true),
    includeCustomFields: z.boolean().optional().default(true),
    includeViews: z.boolean().optional().default(true),
    includeAssignees: z.boolean().optional().default(false),
  })
  .strict();

export const applyProjectTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(64),
    description: z.string().trim().max(500).optional(),
    color: z.string().trim().regex(hexColorRegex).optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    isPrivate: z.boolean().optional().default(false),
    memberIds: z.array(objectIdSchema).max(500).optional().default([]),
    anchorDate: dateInputSchema.optional(),
    includeFolders: z.boolean().optional().default(true),
    includeLists: z.boolean().optional().default(true),
    includeTasks: z.boolean().optional().default(true),
    includeSubtasks: z.boolean().optional().default(true),
    includeChecklists: z.boolean().optional().default(true),
    includeDependencies: z.boolean().optional().default(true),
    includeCustomStatuses: z.boolean().optional().default(true),
    includeCustomFields: z.boolean().optional().default(true),
    includeViews: z.boolean().optional().default(true),
    includeAssignees: z.boolean().optional().default(false),
  })
  .strict();

export type ListTemplatesQueryDto = z.infer<typeof listTemplatesQuerySchema>;
export type CreateTaskTemplateDto = z.infer<typeof createTaskTemplateSchema>;
export type UpdateTaskTemplateDto = z.infer<typeof updateTaskTemplateSchema>;
export type SaveTaskAsTemplateDto = z.infer<typeof saveTaskAsTemplateSchema>;
export type ApplyTaskTemplateDto = z.infer<typeof applyTaskTemplateSchema>;
export type CreateProjectTemplateDto = z.infer<typeof createProjectTemplateSchema>;
export type UpdateProjectTemplateDto = z.infer<typeof updateProjectTemplateSchema>;
export type SaveProjectAsTemplateDto = z.infer<typeof saveProjectAsTemplateSchema>;
export type ApplyProjectTemplateDto = z.infer<typeof applyProjectTemplateSchema>;
