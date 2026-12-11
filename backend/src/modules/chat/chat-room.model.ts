import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import type { UserSummaryDto } from "../users/user.model.js";

export interface IChatRoom {
  workspaceId: mongoose.Types.ObjectId;
  type: "DIRECT";
  participantIds: mongoose.Types.ObjectId[];
  pairKey: string;
  lastMessageText: string;
  lastMessageAt?: Date | null;
  lastMessageSenderId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatRoomDocument extends IChatRoom, Document {
  _id: mongoose.Types.ObjectId;
}

export interface ChatRoomDto {
  id: string;
  workspaceId: string;
  type: "DIRECT";
  participantIds: string[];
  participants: UserSummaryDto[];
  lastMessageText: string;
  lastMessageAt?: string;
  lastMessageSenderId?: string;
  createdAt: string;
  updatedAt: string;
}

const chatRoomSchema = new Schema<ChatRoomDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    type: {
      type: String,
      enum: ["DIRECT"],
      default: "DIRECT",
    },
    participantIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      required: true,
    },
    pairKey: {
      type: String,
      required: true,
      trim: true,
    },
    lastMessageText: {
      type: String,
      default: "",
      maxlength: 300,
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    lastMessageSenderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "chat_rooms",
  }
);

chatRoomSchema.index({ workspaceId: 1, pairKey: 1 }, { unique: true });
chatRoomSchema.index({ workspaceId: 1, participantIds: 1, lastMessageAt: -1 });

export const ChatRoomModel: Model<ChatRoomDocument> =
  (mongoose.models.ChatRoom as Model<ChatRoomDocument> | undefined) ??
  mongoose.model<ChatRoomDocument>("ChatRoom", chatRoomSchema);

export function toChatRoomDto(
  doc: unknown,
  participants: UserSummaryDto[] = []
): ChatRoomDto {
  const serialized = serializeDocument<
    Omit<ChatRoomDto, "participants"> & {
      lastMessageAt?: string | null;
      lastMessageSenderId?: string | null;
    }
  >(doc, ["pairKey"]);

  if (serialized.lastMessageAt === null) delete serialized.lastMessageAt;
  if (serialized.lastMessageSenderId === null) {
    delete serialized.lastMessageSenderId;
  }

  return {
    ...(serialized as Omit<ChatRoomDto, "participants">),
    participants,
  };
}
