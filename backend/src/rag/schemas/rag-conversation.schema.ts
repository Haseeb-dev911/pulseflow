import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import {
  RAG_SOURCE_TYPES,
  type RagCitation,
  type RagQueryMode,
} from "../types/rag.types.js";

export interface IRagStoredMessage {
  role: "user" | "assistant";
  content: string;
  mode?: RagQueryMode;
  citations?: RagCitation[];
  createdAt: Date;
}

export interface IRagConversation {
  workspaceId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  messages: IRagStoredMessage[];
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface RagConversationDocument extends IRagConversation, Document {
  _id: mongoose.Types.ObjectId;
}

export interface RagConversationMessageDto {
  role: "user" | "assistant";
  content: string;
  mode?: RagQueryMode;
  citations?: RagCitation[];
  createdAt: string;
}

export interface RagConversationSummaryDto {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface RagConversationDto extends RagConversationSummaryDto {
  messages: RagConversationMessageDto[];
}

const ragCitationSubSchema = new Schema<RagCitation>(
  {
    index: { type: Number, required: true },
    sourceType: { type: String, enum: RAG_SOURCE_TYPES, required: true },
    sourceId: { type: String, required: true },
    title: { type: String, required: true },
    snippet: { type: String, required: true },
    score: { type: Number, required: true },
    spaceId: { type: String },
    href: { type: String },
  },
  { _id: false }
);

const ragMessageSubSchema = new Schema<IRagStoredMessage>(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 16000 },
    mode: { type: String, enum: ["RAG", "STRUCTURED", "HYBRID", "GUEST"] },
    citations: { type: [ragCitationSubSchema], default: [] },
    createdAt: { type: Date, default: Date.now, required: true },
  },
  { _id: false }
);

const ragConversationSchema = new Schema<RagConversationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    messages: {
      type: [ragMessageSubSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 100,
        message: "Conversation message cap exceeded.",
      },
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "rag_conversations",
  }
);

ragConversationSchema.index({ workspaceId: 1, userId: 1, lastMessageAt: -1 });

export const RagConversationModel: Model<RagConversationDocument> =
  (mongoose.models.RagConversation as Model<RagConversationDocument> | undefined) ??
  mongoose.model<RagConversationDocument>("RagConversation", ragConversationSchema);

export function toRagConversationDto(doc: unknown): RagConversationDto {
  const serialized = serializeDocument<RagConversationDto>(doc);
  return {
    ...serialized,
    messages: serialized.messages ?? [],
    messageCount: serialized.messages?.length ?? 0,
  };
}

export function toRagConversationSummaryDto(
  doc: unknown
): RagConversationSummaryDto {
  const full = toRagConversationDto(doc);
  return {
    id: full.id,
    workspaceId: full.workspaceId,
    userId: full.userId,
    title: full.title,
    messageCount: full.messageCount,
    lastMessageAt: full.lastMessageAt,
    createdAt: full.createdAt,
    updatedAt: full.updatedAt,
  };
}
