import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import {
  CUSTOM_FIELD_TYPES,
  type CustomFieldType,
  type ICustomFieldOption,
} from "../custom-fields/custom-field.model.js";
import {
  STATUS_CATEGORIES,
  type StatusCategory,
} from "../custom-statuses/custom-status.model.js";
import { VIEW_TYPES, type ViewType } from "../spaces/space.model.js";
import {
  TASK_PRIORITIES,
  type CustomFieldPrimitiveValue,
  type TaskPriority,
} from "../tasks/task.model.js";

export const TEMPLATE_VISIBILITIES = ["WORKSPACE", "PRIVATE"] as const;
export type TemplateVisibility = (typeof TEMPLATE_VISIBILITIES)[number];

/* -------------------------------------------------------------------------- */
/* Task Template Types                                                        */
/* -------------------------------------------------------------------------- */

export interface ITemplateSubtaskNode {
  key: string;
  parentKey?: string | null;
  title: string;
  completed: boolean;
  assigneeId?: mongoose.Types.ObjectId | null;
  dueOffsetDays?: number | null;
  order: number;
}

export interface TemplateSubtaskNodeDto {
  key: string;
  parentKey?: string;
  title: string;
  completed: boolean;
  assigneeId?: string;
  dueOffsetDays?: number;
  order: number;
}

export interface ITemplateChecklistItem {
  title: string;
  completed: boolean;
  order: number;
}

export interface TemplateChecklistItemDto {
  title: string;
  completed: boolean;
  order: number;
}

export interface ITaskTemplateCustomFieldEntry {
  fieldId?: mongoose.Types.ObjectId | null;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: ICustomFieldOption[];
  value: CustomFieldPrimitiveValue;
}

export interface TaskTemplateCustomFieldEntryDto {
  fieldId?: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: ICustomFieldOption[];
  value: CustomFieldPrimitiveValue;
}

export interface ITemplateAttachmentRef {
  sourceAttachmentId?: mongoose.Types.ObjectId | null;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageKey?: string | null;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url?: string | null;
}

export interface TemplateAttachmentRefDto {
  sourceAttachmentId?: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url?: string;
}

export interface ITaskTemplatePayload {
  title: string;
  description: string;
  priority: TaskPriority;
  statusId?: mongoose.Types.ObjectId | null;
  statusCategory?: StatusCategory | null;
  tags: string[];
  estimatedMinutes?: number | null;
  storyPoints?: number | null;
  startOffsetDays?: number | null;
  dueOffsetDays?: number | null;
  assigneeIds: mongoose.Types.ObjectId[];
  watcherIds: mongoose.Types.ObjectId[];
  subtasks: ITemplateSubtaskNode[];
  checklistItems: ITemplateChecklistItem[];
  customFields: ITaskTemplateCustomFieldEntry[];
  dependencyTaskIds: mongoose.Types.ObjectId[];
  attachments: ITemplateAttachmentRef[];
}

export interface TaskTemplatePayloadDto {
  title: string;
  description: string;
  priority: TaskPriority;
  statusId?: string;
  statusCategory?: StatusCategory;
  tags: string[];
  estimatedMinutes?: number;
  storyPoints?: number;
  startOffsetDays?: number;
  dueOffsetDays?: number;
  assigneeIds: string[];
  watcherIds: string[];
  subtasks: TemplateSubtaskNodeDto[];
  checklistItems: TemplateChecklistItemDto[];
  customFields: TaskTemplateCustomFieldEntryDto[];
  dependencyTaskIds: string[];
  attachments: TemplateAttachmentRefDto[];
}

export interface ITaskTemplate {
  workspaceId: mongoose.Types.ObjectId;
  createdById: mongoose.Types.ObjectId;
  visibility: TemplateVisibility;
  name: string;
  description: string;
  category: string;
  tags: string[];
  sourceTaskId?: mongoose.Types.ObjectId | null;
  template: ITaskTemplatePayload;
  usageCount: number;
  isArchived: boolean;
  archivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskTemplateDocument extends ITaskTemplate, Document {
  _id: mongoose.Types.ObjectId;
}

export interface TaskTemplateDto {
  id: string;
  workspaceId: string;
  createdById: string;
  visibility: TemplateVisibility;
  name: string;
  description: string;
  category: string;
  tags: string[];
  sourceTaskId?: string;
  template: TaskTemplatePayloadDto;
  usageCount: number;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* Project Template Types                                                     */
/* -------------------------------------------------------------------------- */

export interface IProjectTemplateStatus {
  key: string;
  name: string;
  color: string;
  category: StatusCategory;
  order: number;
  isDefault: boolean;
}

export interface IProjectTemplateCustomField {
  key: string;
  name: string;
  type: CustomFieldType;
  description?: string;
  required: boolean;
  options: ICustomFieldOption[];
}

export interface IProjectTemplateFolder {
  key: string;
  name: string;
  description?: string;
  color: string;
  isCollapsed: boolean;
  order: number;
}

export interface IProjectTemplateList {
  key: string;
  folderKey?: string | null;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  enabledViews: ViewType[];
  statusKeys: string[];
  order: number;
}

export interface IProjectTemplateTaskCustomFieldVal {
  fieldKey: string;
  value: CustomFieldPrimitiveValue;
}

export interface IProjectTemplateTask {
  key: string;
  listKey: string;
  title: string;
  description: string;
  priority: TaskPriority;
  statusKey?: string | null;
  tags: string[];
  estimatedMinutes?: number | null;
  storyPoints?: number | null;
  startOffsetDays?: number | null;
  dueOffsetDays?: number | null;
  assigneeIds: mongoose.Types.ObjectId[];
  order: number;
  subtasks: ITemplateSubtaskNode[];
  checklistItems: ITemplateChecklistItem[];
  customFieldValues: IProjectTemplateTaskCustomFieldVal[];
  dependsOnTaskKeys: string[];
}

export interface IProjectTemplateSpaceConfig {
  name: string;
  description: string;
  color: string;
  icon: string;
  defaultView: ViewType;
  enabledViews: ViewType[];
}

export interface IProjectTemplate {
  workspaceId: mongoose.Types.ObjectId;
  createdById: mongoose.Types.ObjectId;
  visibility: TemplateVisibility;
  name: string;
  description: string;
  category: string;
  tags: string[];
  sourceSpaceId?: mongoose.Types.ObjectId | null;
  spaceConfig: IProjectTemplateSpaceConfig;
  customStatuses: IProjectTemplateStatus[];
  customFields: IProjectTemplateCustomField[];
  folders: IProjectTemplateFolder[];
  lists: IProjectTemplateList[];
  tasks: IProjectTemplateTask[];
  usageCount: number;
  isArchived: boolean;
  archivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectTemplateDocument extends IProjectTemplate, Document {
  _id: mongoose.Types.ObjectId;
}

export interface ProjectTemplateTaskDto {
  key: string;
  listKey: string;
  title: string;
  description: string;
  priority: TaskPriority;
  statusKey?: string;
  tags: string[];
  estimatedMinutes?: number;
  storyPoints?: number;
  startOffsetDays?: number;
  dueOffsetDays?: number;
  assigneeIds: string[];
  order: number;
  subtasks: TemplateSubtaskNodeDto[];
  checklistItems: TemplateChecklistItemDto[];
  customFieldValues: IProjectTemplateTaskCustomFieldVal[];
  dependsOnTaskKeys: string[];
}

export interface ProjectTemplateListDto {
  key: string;
  folderKey?: string;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  enabledViews: ViewType[];
  statusKeys: string[];
  order: number;
}

export interface ProjectTemplateDto {
  id: string;
  workspaceId: string;
  createdById: string;
  visibility: TemplateVisibility;
  name: string;
  description: string;
  category: string;
  tags: string[];
  sourceSpaceId?: string;
  spaceConfig: IProjectTemplateSpaceConfig;
  customStatuses: IProjectTemplateStatus[];
  customFields: IProjectTemplateCustomField[];
  folders: IProjectTemplateFolder[];
  lists: ProjectTemplateListDto[];
  tasks: ProjectTemplateTaskDto[];
  usageCount: number;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* Mongoose Schemas                                                           */
/* -------------------------------------------------------------------------- */

const fieldOptionSchema = new Schema<ICustomFieldOption>(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    label: { type: String, required: true, trim: true, maxlength: 64 },
    color: { type: String, required: true, trim: true, maxlength: 20 },
  },
  { _id: false }
);

const subtaskNodeSchema = new Schema<ITemplateSubtaskNode>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    parentKey: { type: String, trim: true, maxlength: 64, default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    completed: { type: Boolean, default: false },
    assigneeId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    dueOffsetDays: { type: Number, default: null },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const checklistItemSchema = new Schema<ITemplateChecklistItem>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    completed: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const taskTemplateCustomFieldSchema = new Schema<ITaskTemplateCustomFieldEntry>(
  {
    fieldId: {
      type: Schema.Types.ObjectId,
      ref: "CustomField",
      default: null,
    },
    name: { type: String, required: true, trim: true, maxlength: 64 },
    type: { type: String, enum: CUSTOM_FIELD_TYPES, required: true },
    required: { type: Boolean, default: false },
    options: { type: [fieldOptionSchema], default: [] },
    value: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const attachmentRefSchema = new Schema<ITemplateAttachmentRef>(
  {
    sourceAttachmentId: {
      type: Schema.Types.ObjectId,
      ref: "Attachment",
      default: null,
    },
    name: { type: String, required: true, trim: true, maxlength: 255 },
    mimeType: { type: String, required: true, trim: true, maxlength: 150 },
    sizeBytes: { type: Number, required: true, min: 1 },
    storageKey: { type: String, default: null, select: false },
    storageProvider: {
      type: String,
      enum: ["LOCAL", "CLOUDINARY"],
      default: "LOCAL",
    },
    url: { type: String, trim: true, maxlength: 500, default: null },
  },
  { _id: false }
);

const taskTemplateSchema = new Schema<TaskTemplateDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    visibility: {
      type: String,
      enum: TEMPLATE_VISIBILITIES,
      default: "WORKSPACE",
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: { type: String, default: "", trim: true, maxlength: 1000 },
    category: {
      type: String,
      default: "General",
      trim: true,
      maxlength: 60,
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 20,
        message: "A template cannot exceed 20 tags.",
      },
    },
    sourceTaskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },
    template: {
      title: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 200,
      },
      description: { type: String, default: "", maxlength: 20000 },
      priority: {
        type: String,
        enum: TASK_PRIORITIES,
        default: "NORMAL",
      },
      statusId: {
        type: Schema.Types.ObjectId,
        ref: "CustomStatus",
        default: null,
      },
      statusCategory: {
        type: String,
        enum: STATUS_CATEGORIES,
        default: null,
      },
      tags: {
        type: [{ type: String, trim: true, maxlength: 50 }],
        default: [],
      },
      estimatedMinutes: { type: Number, min: 0, default: null },
      storyPoints: { type: Number, min: 0, default: null },
      startOffsetDays: { type: Number, default: null },
      dueOffsetDays: { type: Number, default: null },
      assigneeIds: {
        type: [{ type: Schema.Types.ObjectId, ref: "User" }],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 25,
          message: "Cannot exceed 25 template assignees.",
        },
      },
      watcherIds: {
        type: [{ type: Schema.Types.ObjectId, ref: "User" }],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 50,
          message: "Cannot exceed 50 template watchers.",
        },
      },
      subtasks: {
        type: [subtaskNodeSchema],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 100,
          message: "A task template cannot exceed 100 subtasks.",
        },
      },
      checklistItems: {
        type: [checklistItemSchema],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 50,
          message: "A task template cannot exceed 50 checklist items.",
        },
      },
      customFields: {
        type: [taskTemplateCustomFieldSchema],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 50,
          message: "A task template cannot exceed 50 custom fields.",
        },
      },
      dependencyTaskIds: {
        type: [{ type: Schema.Types.ObjectId, ref: "Task" }],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 25,
          message: "A task template cannot exceed 25 dependencies.",
        },
      },
      attachments: {
        type: [attachmentRefSchema],
        default: [],
        validate: {
          validator: (arr: unknown[]) => arr.length <= 25,
          message: "A task template cannot exceed 25 attachment references.",
        },
      },
    },
    usageCount: { type: Number, default: 0, min: 0 },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "task_templates",
  }
);

taskTemplateSchema.index({
  workspaceId: 1,
  isArchived: 1,
  visibility: 1,
  updatedAt: -1,
});
taskTemplateSchema.index({
  workspaceId: 1,
  createdById: 1,
  visibility: 1,
  isArchived: 1,
});
taskTemplateSchema.index({
  workspaceId: 1,
  name: "text",
  description: "text",
  category: "text",
  tags: "text",
});

export const TaskTemplateModel: Model<TaskTemplateDocument> =
  (mongoose.models.TaskTemplate as Model<TaskTemplateDocument> | undefined) ??
  mongoose.model<TaskTemplateDocument>("TaskTemplate", taskTemplateSchema);

const projectTemplateStatusSchema = new Schema<IProjectTemplateStatus>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    color: { type: String, required: true, trim: true, maxlength: 20 },
    category: { type: String, enum: STATUS_CATEGORIES, required: true },
    order: { type: Number, default: 0 },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false }
);

const projectTemplateFieldSchema = new Schema<IProjectTemplateCustomField>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    name: { type: String, required: true, trim: true, maxlength: 64 },
    type: { type: String, enum: CUSTOM_FIELD_TYPES, required: true },
    description: { type: String, trim: true, maxlength: 500 },
    required: { type: Boolean, default: false },
    options: { type: [fieldOptionSchema], default: [] },
  },
  { _id: false }
);

const projectTemplateFolderSchema = new Schema<IProjectTemplateFolder>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    name: { type: String, required: true, trim: true, maxlength: 64 },
    description: { type: String, trim: true, maxlength: 500 },
    color: { type: String, default: "#6366F1", trim: true, maxlength: 20 },
    isCollapsed: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const projectTemplateListSchema = new Schema<IProjectTemplateList>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    folderKey: { type: String, trim: true, maxlength: 64, default: null },
    name: { type: String, required: true, trim: true, maxlength: 64 },
    description: { type: String, trim: true, maxlength: 500 },
    color: { type: String, trim: true, maxlength: 20 },
    defaultView: { type: String, enum: VIEW_TYPES, default: "LIST" },
    enabledViews: {
      type: [{ type: String, enum: VIEW_TYPES }],
      default: ["LIST", "BOARD", "CALENDAR", "TIMELINE"],
    },
    statusKeys: { type: [{ type: String, trim: true, maxlength: 64 }], default: [] },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const projectTemplateTaskSchema = new Schema<IProjectTemplateTask>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    listKey: { type: String, required: true, trim: true, maxlength: 64 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 20000 },
    priority: { type: String, enum: TASK_PRIORITIES, default: "NORMAL" },
    statusKey: { type: String, trim: true, maxlength: 64, default: null },
    tags: { type: [{ type: String, trim: true, maxlength: 50 }], default: [] },
    estimatedMinutes: { type: Number, min: 0, default: null },
    storyPoints: { type: Number, min: 0, default: null },
    startOffsetDays: { type: Number, default: null },
    dueOffsetDays: { type: Number, default: null },
    assigneeIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    order: { type: Number, default: 0 },
    subtasks: {
      type: [subtaskNodeSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A project template task cannot exceed 50 subtasks.",
      },
    },
    checklistItems: {
      type: [checklistItemSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A project template task cannot exceed 50 checklist items.",
      },
    },
    customFieldValues: {
      type: [
        new Schema<IProjectTemplateTaskCustomFieldVal>(
          {
            fieldKey: { type: String, required: true, trim: true, maxlength: 64 },
            value: { type: Schema.Types.Mixed, default: null },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    dependsOnTaskKeys: {
      type: [{ type: String, trim: true, maxlength: 64 }],
      default: [],
    },
  },
  { _id: false }
);

const projectTemplateSchema = new Schema<ProjectTemplateDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    visibility: {
      type: String,
      enum: TEMPLATE_VISIBILITIES,
      default: "WORKSPACE",
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: { type: String, default: "", trim: true, maxlength: 1000 },
    category: {
      type: String,
      default: "General",
      trim: true,
      maxlength: 60,
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
    },
    sourceSpaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      default: null,
    },
    spaceConfig: {
      name: { type: String, required: true, trim: true, maxlength: 64 },
      description: { type: String, default: "", trim: true, maxlength: 500 },
      color: { type: String, default: "#6366F1", trim: true, maxlength: 20 },
      icon: { type: String, default: "Layers", trim: true, maxlength: 64 },
      defaultView: { type: String, enum: VIEW_TYPES, default: "LIST" },
      enabledViews: {
        type: [{ type: String, enum: VIEW_TYPES }],
        default: ["LIST", "BOARD", "CALENDAR", "TIMELINE"],
      },
    },
    customStatuses: {
      type: [projectTemplateStatusSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 25,
        message: "A project template cannot exceed 25 statuses.",
      },
    },
    customFields: {
      type: [projectTemplateFieldSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A project template cannot exceed 50 custom fields.",
      },
    },
    folders: {
      type: [projectTemplateFolderSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A project template cannot exceed 50 folders.",
      },
    },
    lists: {
      type: [projectTemplateListSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 100,
        message: "A project template cannot exceed 100 lists.",
      },
    },
    tasks: {
      type: [projectTemplateTaskSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 300,
        message: "A project template cannot exceed 300 tasks.",
      },
    },
    usageCount: { type: Number, default: 0, min: 0 },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "project_templates",
  }
);

projectTemplateSchema.index({
  workspaceId: 1,
  isArchived: 1,
  visibility: 1,
  updatedAt: -1,
});
projectTemplateSchema.index({
  workspaceId: 1,
  createdById: 1,
  visibility: 1,
  isArchived: 1,
});
projectTemplateSchema.index({
  workspaceId: 1,
  name: "text",
  description: "text",
  category: "text",
  tags: "text",
});

export const ProjectTemplateModel: Model<ProjectTemplateDocument> =
  (mongoose.models.ProjectTemplate as
    | Model<ProjectTemplateDocument>
    | undefined) ??
  mongoose.model<ProjectTemplateDocument>(
    "ProjectTemplate",
    projectTemplateSchema
  );

/* -------------------------------------------------------------------------- */
/* DTO Mappers                                                                */
/* -------------------------------------------------------------------------- */

function stripNullFields(obj: object): void {
  const rec = obj as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    if (rec[key] === null) {
      delete rec[key];
    }
  }
}

export function toTaskTemplateDto(doc: unknown): TaskTemplateDto {
  const serialized = serializeDocument<
    TaskTemplateDto & {
      sourceTaskId?: string | null;
      archivedAt?: string | null;
      template: TaskTemplatePayloadDto & {
        statusId?: string | null;
        statusCategory?: StatusCategory | null;
        estimatedMinutes?: number | null;
        storyPoints?: number | null;
        startOffsetDays?: number | null;
        dueOffsetDays?: number | null;
        subtasks: Array<
          TemplateSubtaskNodeDto & {
            parentKey?: string | null;
            assigneeId?: string | null;
            dueOffsetDays?: number | null;
          }
        >;
        customFields: Array<
          TaskTemplateCustomFieldEntryDto & { fieldId?: string | null }
        >;
        attachments: Array<
          TemplateAttachmentRefDto & {
            sourceAttachmentId?: string | null;
            storageKey?: string | null;
            url?: string | null;
          }
        >;
      };
    }
  >(doc);

  if (serialized.sourceTaskId === null) delete serialized.sourceTaskId;
  if (serialized.archivedAt === null) delete serialized.archivedAt;

  const tpl = serialized.template;
  if (tpl) {
    stripNullFields(tpl);
    tpl.subtasks = (tpl.subtasks ?? []).map((st) => {
      const cleaned = { ...st };
      stripNullFields(cleaned);
      return cleaned;
    });
    tpl.customFields = (tpl.customFields ?? []).map((cf) => {
      const cleaned = { ...cf };
      stripNullFields(cleaned);
      return cleaned;
    });
    tpl.attachments = (tpl.attachments ?? []).map((att) => {
      const cleaned: TemplateAttachmentRefDto & { storageKey?: string | null } = {
        ...att,
      };
      delete cleaned.storageKey;
      stripNullFields(cleaned);
      return cleaned;
    });
  }

  return serialized as TaskTemplateDto;
}

export function toProjectTemplateDto(doc: unknown): ProjectTemplateDto {
  const serialized = serializeDocument<
    ProjectTemplateDto & {
      sourceSpaceId?: string | null;
      archivedAt?: string | null;
      lists: Array<ProjectTemplateListDto & { folderKey?: string | null }>;
      tasks: Array<
        ProjectTemplateTaskDto & {
          statusKey?: string | null;
          estimatedMinutes?: number | null;
          storyPoints?: number | null;
          startOffsetDays?: number | null;
          dueOffsetDays?: number | null;
          subtasks: Array<
            TemplateSubtaskNodeDto & {
              parentKey?: string | null;
              assigneeId?: string | null;
              dueOffsetDays?: number | null;
            }
          >;
        }
      >;
    }
  >(doc);

  if (serialized.sourceSpaceId === null) delete serialized.sourceSpaceId;
  if (serialized.archivedAt === null) delete serialized.archivedAt;

  serialized.lists = (serialized.lists ?? []).map((l) => {
    const cleaned = { ...l };
    stripNullFields(cleaned);
    return cleaned;
  });

  serialized.tasks = (serialized.tasks ?? []).map((t) => {
    const cleaned = { ...t };
    stripNullFields(cleaned);
    cleaned.subtasks = (cleaned.subtasks ?? []).map((st) => {
      const subCleaned = { ...st };
      stripNullFields(subCleaned);
      return subCleaned;
    });
    return cleaned;
  });

  return serialized as ProjectTemplateDto;
}
