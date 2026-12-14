import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import {
  WHITEBOARD_ENTITY_KINDS,
  WHITEBOARD_OBJECT_TYPES,
} from "./whiteboard-object.model.js";
import {
  WHITEBOARD_BACKGROUNDS,
  WHITEBOARD_VISIBILITIES,
} from "./whiteboard.model.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const whiteboardWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const whiteboardItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  boardId: objectIdSchema,
});

export const whiteboardSnapshotParamsSchema = z.object({
  workspaceId: objectIdSchema,
  boardId: objectIdSchema,
  snapshotId: objectIdSchema,
});

export const whiteboardCommentParamsSchema = z.object({
  workspaceId: objectIdSchema,
  boardId: objectIdSchema,
  commentId: objectIdSchema,
});

export const listWhiteboardsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  isArchived: booleanStringSchema.optional(),
  search: z.string().trim().max(150).optional(),
});

export const createWhiteboardSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Whiteboard title is required.")
      .max(150, "Whiteboard title cannot exceed 150 characters."),
    description: z.string().trim().max(600).optional(),
    visibility: z.enum(WHITEBOARD_VISIBILITIES).optional(),
    background: z.enum(WHITEBOARD_BACKGROUNDS).optional(),
    collaboratorIds: z.array(objectIdSchema).max(100).optional(),
  })
  .strict();

export const updateWhiteboardSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    title: z.string().trim().min(1).max(150).optional(),
    description: z.string().trim().max(600).optional(),
    visibility: z.enum(WHITEBOARD_VISIBILITIES).optional(),
    background: z.enum(WHITEBOARD_BACKGROUNDS).optional(),
    collaboratorIds: z.array(objectIdSchema).max(100).optional(),
    isArchived: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

const whiteboardPointSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
  })
  .strict();

const whiteboardEntityRefSchema = z
  .object({
    kind: z.enum(WHITEBOARD_ENTITY_KINDS),
    entityId: objectIdSchema,
  })
  .strict();

export const whiteboardObjectInputSchema = z
  .object({
    clientId: z.string().trim().min(1).max(80),
    type: z.enum(WHITEBOARD_OBJECT_TYPES),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().min(0).max(20000),
    height: z.number().finite().min(0).max(20000),
    x2: z.number().finite().optional(),
    y2: z.number().finite().optional(),
    fromObjectId: z.string().trim().max(80).optional(),
    toObjectId: z.string().trim().max(80).optional(),
    points: z.array(whiteboardPointSchema).max(2000).optional(),
    text: z.string().max(4000).optional(),
    fillColor: z.string().trim().max(32).optional(),
    strokeColor: z.string().trim().max(32).optional(),
    strokeWidth: z.number().min(1).max(24).optional(),
    fontSize: z.number().min(10).max(72).optional(),
    groupId: z.string().trim().max(80).optional(),
    zIndex: z.number().int().optional(),
    entityRef: whiteboardEntityRefSchema.optional(),
  })
  .strict();

export const syncWhiteboardObjectsSchema = z
  .object({
    upsertObjects: z.array(whiteboardObjectInputSchema).max(250).default([]),
    deleteClientIds: z.array(z.string().trim().min(1).max(80)).max(250).default([]),
  })
  .strict()
  .refine(
    (d) => d.upsertObjects.length > 0 || d.deleteClientIds.length > 0,
    { message: "Provide objects to upsert or delete." }
  );

export const createWhiteboardSnapshotSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
  })
  .strict();

export const createWhiteboardCommentSchema = z
  .object({
    objectId: z.string().trim().max(80).optional(),
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

export const updateWhiteboardCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(4000).optional(),
    resolved: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one field to update.",
  });

export type WhiteboardWorkspaceParamsDto = z.infer<
  typeof whiteboardWorkspaceParamsSchema
>;
export type WhiteboardItemParamsDto = z.infer<
  typeof whiteboardItemParamsSchema
>;
export type WhiteboardSnapshotParamsDto = z.infer<
  typeof whiteboardSnapshotParamsSchema
>;
export type WhiteboardCommentParamsDto = z.infer<
  typeof whiteboardCommentParamsSchema
>;
export type ListWhiteboardsQueryDto = z.infer<
  typeof listWhiteboardsQuerySchema
>;
export type CreateWhiteboardDto = z.infer<typeof createWhiteboardSchema>;
export type UpdateWhiteboardDto = z.infer<typeof updateWhiteboardSchema>;
export type WhiteboardObjectInputDto = z.infer<
  typeof whiteboardObjectInputSchema
>;
export type SyncWhiteboardObjectsDto = z.infer<
  typeof syncWhiteboardObjectsSchema
>;
export type CreateWhiteboardSnapshotDto = z.infer<
  typeof createWhiteboardSnapshotSchema
>;
export type CreateWhiteboardCommentDto = z.infer<
  typeof createWhiteboardCommentSchema
>;
export type UpdateWhiteboardCommentDto = z.infer<
  typeof updateWhiteboardCommentSchema
>;
