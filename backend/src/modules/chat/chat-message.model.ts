import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IChatMessage {
  workspaceId: mongoose.Types.ObjectId;
  roomId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessageDocument extends IChatMessage, Document {
  _id: mongoose.Types.ObjectId;
}

export interface ChatMessageDto {
  id: string;
  workspaceId: string;
  roomId: string;
  senderId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

const chatMessageSchema = new Schema<ChatMessageDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: "ChatRoom",
      required: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 4000,
    },
  },
  {
    timestamps: true,
    collection: "chat_messages",
  }
);

chatMessageSchema.index({ workspaceId: 1, roomId: 1, createdAt: 1 });

export const ChatMessageModel: Model<ChatMessageDocument> =
  (mongoose.models.ChatMessage as Model<ChatMessageDocument> | undefined) ??
  mongoose.model<ChatMessageDocument>("ChatMessage", chatMessageSchema);

export function toChatMessageDto(doc: unknown): ChatMessageDto {
  return serializeDocument<ChatMessageDto>(doc);
}
