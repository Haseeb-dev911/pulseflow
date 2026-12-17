import mongoose, { Schema, type Document, type Model } from "mongoose";
import { z } from "zod";
import { env } from "../../config/env.js";
import { objectIdSchema } from "../../middleware/validate.js";
import {
  DOC_CLASSIFICATIONS,
  RAG_SOURCE_TYPES,
  RAG_VISIBILITIES,
  type DocClassification,
  type RagSourceType,
  type RagVisibility,
} from "../types/rag.types.js";

export const DEFAULT_RAG_VECTOR_COLLECTION = "ai_knowledge_chunks";

export interface IRagChunkDocument {
  workspaceId: mongoose.Types.ObjectId;
  sourceType: RagSourceType;
  sourceId: mongoose.Types.ObjectId;
  parentSourceId?: mongoose.Types.ObjectId | null;
  spaceId?: mongoose.Types.ObjectId | null;
  visibility: RagVisibility;
  isArchived: boolean;
  chunkIndex: number;
  title: string;
  sourcePath?: string | null;
  featureModule?: string | null;
  docClassification?: DocClassification | null;
  content: string;
  contentHash: string;
  embedding: number[];
  embeddingModel: string;
  ingestionRunId?: string | null;
  sourceCreatedAt?: Date | null;
  sourceUpdatedAt: Date;
  ingestedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface RagChunkRecord extends IRagChunkDocument, Document {
  _id: mongoose.Types.ObjectId;
}

const ragChunkSchema = new Schema<RagChunkRecord>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    sourceType: {
      type: String,
      enum: RAG_SOURCE_TYPES,
      required: true,
    },
    sourceId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    parentSourceId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      default: null,
    },
    visibility: {
      type: String,
      enum: RAG_VISIBILITIES,
      default: "WORKSPACE",
      required: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      required: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    sourcePath: {
      type: String,
      default: null,
      trim: true,
      maxlength: 400,
    },
    featureModule: {
      type: String,
      default: null,
      trim: true,
      maxlength: 140,
    },
    docClassification: {
      type: String,
      enum: [...DOC_CLASSIFICATIONS, null],
      default: null,
    },
    content: {
      type: String,
      required: true,
      maxlength: 12000,
    },
    contentHash: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (arr: unknown[]) =>
          Array.isArray(arr) && arr.length >= 128 && arr.length <= 3072,
        message: "Embedding vector length must be between 128 and 3072.",
      },
    },
    embeddingModel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    ingestionRunId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    sourceCreatedAt: {
      type: Date,
      default: null,
    },
    sourceUpdatedAt: {
      type: Date,
      required: true,
    },
    ingestedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: env.RAG_VECTOR_COLLECTION || DEFAULT_RAG_VECTOR_COLLECTION,
  }
);

ragChunkSchema.index(
  { workspaceId: 1, sourceType: 1, sourceId: 1, chunkIndex: 1 },
  { unique: true }
);
ragChunkSchema.index({ workspaceId: 1, sourceType: 1, sourceId: 1 });
ragChunkSchema.index({ workspaceId: 1, parentSourceId: 1 });
ragChunkSchema.index({ workspaceId: 1, spaceId: 1, visibility: 1, isArchived: 1 });
ragChunkSchema.index({ workspaceId: 1, sourceType: 1, sourcePath: 1 });
ragChunkSchema.index({ ingestionRunId: 1 });

const collectionModelCache = new Map<string, Model<RagChunkRecord>>();

/**
 * Returns the Mongoose model bound to the target Atlas RAG collection
 * (primary `env.RAG_VECTOR_COLLECTION` or a temporary staging collection during rebuild).
 * Always reuses the single application Mongoose connection.
 */
export function getRagChunkModel(
  collectionName?: string
): Model<RagChunkRecord> {
  const targetCollection =
    collectionName?.trim() ||
    env.RAG_VECTOR_COLLECTION ||
    DEFAULT_RAG_VECTOR_COLLECTION;

  if (targetCollection === (env.RAG_VECTOR_COLLECTION || DEFAULT_RAG_VECTOR_COLLECTION)) {
    const existingDefault = mongoose.models.RagChunk as
      | Model<RagChunkRecord>
      | undefined;
    if (existingDefault) {
      return existingDefault;
    }
    const createdDefault = mongoose.model<RagChunkRecord>(
      "RagChunk",
      ragChunkSchema,
      targetCollection
    );
    collectionModelCache.set(targetCollection, createdDefault);
    return createdDefault;
  }

  const cached = collectionModelCache.get(targetCollection);
  if (cached) {
    return cached;
  }

  const modelName = `RagChunk_${targetCollection.replace(/[^a-zA-Z0-9_]/g, "_")}`;
  const existing = mongoose.models[modelName] as
    | Model<RagChunkRecord>
    | undefined;
  if (existing) {
    collectionModelCache.set(targetCollection, existing);
    return existing;
  }

  const created = mongoose.model<RagChunkRecord>(
    modelName,
    ragChunkSchema,
    targetCollection
  );
  collectionModelCache.set(targetCollection, created);
  return created;
}

export const RagChunkModel = getRagChunkModel();

export interface AtlasVectorSearchIndexDefinition {
  name: string;
  type: "vectorSearch";
  definition: {
    fields: Array<
      | {
          type: "vector";
          path: "embedding";
          numDimensions: number;
          similarity: "cosine";
        }
      | {
          type: "filter";
          path: string;
        }
    >;
  };
}

/**
 * Canonical MongoDB Atlas Vector Search index specification for `ai_knowledge_chunks`
 * (or the configured `RAG_VECTOR_COLLECTION`). Standard Mongoose indexes do NOT create
 * Atlas Vector Search indexes automatically; apply this definition in MongoDB Atlas.
 */
export function buildAtlasVectorIndexDefinition(): AtlasVectorSearchIndexDefinition {
  return {
    name: env.ATLAS_VECTOR_INDEX_NAME || "rag_vector_index",
    type: "vectorSearch",
    definition: {
      fields: [
        {
          type: "vector",
          path: "embedding",
          numDimensions: env.GEMINI_EMBEDDING_DIMENSIONS,
          similarity: "cosine",
        },
        { type: "filter", path: "workspaceId" },
        { type: "filter", path: "sourceType" },
        { type: "filter", path: "visibility" },
        { type: "filter", path: "isArchived" },
        { type: "filter", path: "spaceId" },
      ],
    },
  };
}

export const ragVisibilitySchema = z.enum(RAG_VISIBILITIES);

export const ragScopeSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    sourceTypes: z.array(z.enum(RAG_SOURCE_TYPES)).min(1).max(8).optional(),
  })
  .strict();

export const ragTurnSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(2000),
  })
  .strict();

export const ragChatRequestSchema = z
  .object({
    message: z.string().trim().min(1, "Message is required.").max(2000),
    history: z.array(ragTurnSchema).max(10).optional(),
    scope: ragScopeSchema.optional(),
  })
  .strict();

export const ragGuestChatRequestSchema = z
  .object({
    message: z.string().trim().min(1, "Message is required.").max(1500),
    history: z.array(ragTurnSchema).max(10).optional(),
  })
  .strict();

export type ValidatedRagChatBody = z.infer<typeof ragChatRequestSchema>;
export type ValidatedRagGuestChatBody = z.infer<typeof ragGuestChatRequestSchema>;
