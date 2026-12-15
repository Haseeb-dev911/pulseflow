import { emitToUser } from "../../infrastructure/socket/socket.server.js";
import { AppError } from "../../shared/errors/app-error.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import {
  ChatMessageModel,
  toChatMessageDto,
  type ChatMessageDto,
} from "./chat-message.model.js";
import {
  ChatRoomModel,
  toChatRoomDto,
  type ChatRoomDocument,
  type ChatRoomDto,
} from "./chat-room.model.js";

function isMongoDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

export class ChatService {
  private async hydrateRooms(
    rooms: readonly ChatRoomDocument[]
  ): Promise<ChatRoomDto[]> {
    if (rooms.length === 0) return [];

    const userIdSet = new Set<string>();
    for (const room of rooms) {
      for (const pid of room.participantIds) {
        userIdSet.add(pid.toString());
      }
    }

    const users = await userRepository.findByIds(Array.from(userIdSet));
    const userMap = new Map<string, UserSummaryDto>();
    for (const user of users) {
      const summary = toUserSummary(user);
      userMap.set(summary.id, summary);
    }

    return rooms.map((room) => {
      const participants = room.participantIds
        .map((pid) => userMap.get(pid.toString()))
        .filter((u): u is UserSummaryDto => Boolean(u));
      return toChatRoomDto(room, participants);
    });
  }

  async listRooms(workspaceId: string, userId: string): Promise<ChatRoomDto[]> {
    const rooms = await ChatRoomModel.find({
      workspaceId,
      participantIds: userId,
    })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .exec();

    return this.hydrateRooms(rooms);
  }

  async getOrCreateDirectRoom(
    workspaceId: string,
    callerId: string,
    targetUserId: string
  ): Promise<ChatRoomDto> {
    if (callerId === targetUserId) {
      throw AppError.badRequest(
        "Select another workspace member to start a conversation."
      );
    }

    const targetMembership = await membershipRepository.findActiveMembership(
      workspaceId,
      targetUserId
    );
    if (!targetMembership) {
      throw AppError.notFound("Target member is not active in this workspace.");
    }

    const sortedPair = [callerId, targetUserId].sort();
    const pairKey = `${sortedPair[0]}_${sortedPair[1]}`;

    let room = await ChatRoomModel.findOne({ workspaceId, pairKey }).exec();
    let createdNew = false;

    if (!room) {
      try {
        room = await ChatRoomModel.create({
          workspaceId,
          type: "DIRECT",
          participantIds: sortedPair,
          pairKey,
          lastMessageText: "",
        });
        createdNew = true;
      } catch (err) {
        if (isMongoDuplicateKeyError(err)) {
          room = await ChatRoomModel.findOne({ workspaceId, pairKey }).exec();
        } else {
          throw err;
        }
      }
    }

    if (!room) {
      throw AppError.internal("Could not create conversation room.");
    }

    const [hydrated] = await this.hydrateRooms([room]);
    if (createdNew) {
      for (const pid of hydrated.participantIds) {
        emitToUser(pid, "chat:room", { room: hydrated });
      }
    }

    return hydrated;
  }

  async listMessages(
    workspaceId: string,
    roomId: string,
    callerId: string,
    limit = 100
  ): Promise<ChatMessageDto[]> {
    const room = await ChatRoomModel.findOne({
      _id: roomId,
      workspaceId,
    })
      .lean()
      .exec();

    if (!room) {
      throw AppError.notFound("Conversation room not found.");
    }

    const isParticipant = room.participantIds.some(
      (pid) => pid.toString() === callerId
    );
    if (!isParticipant) {
      throw AppError.forbidden("You do not have access to this conversation.");
    }

    const docs = await ChatMessageModel.find({ workspaceId, roomId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();

    return docs.reverse().map((doc) => toChatMessageDto(doc));
  }

  async sendMessage(
    workspaceId: string,
    roomId: string,
    callerId: string,
    content: string
  ): Promise<{ message: ChatMessageDto; room: ChatRoomDto }> {
    const trimmed = content.trim();
    if (!trimmed) {
      throw AppError.badRequest("Message cannot be empty.");
    }

    const room = await ChatRoomModel.findOne({
      _id: roomId,
      workspaceId,
    }).exec();

    if (!room) {
      throw AppError.notFound("Conversation room not found.");
    }

    const isParticipant = room.participantIds.some(
      (pid) => pid.toString() === callerId
    );
    if (!isParticipant) {
      throw AppError.forbidden("You do not have access to this conversation.");
    }

    const messageDoc = await ChatMessageModel.create({
      workspaceId,
      roomId,
      senderId: callerId,
      content: trimmed,
    });

    const preview =
      trimmed.length > 200 ? `${trimmed.slice(0, 197)}...` : trimmed;
    const updatedRoom =
      (await ChatRoomModel.findByIdAndUpdate(
        room._id,
        {
          $set: {
            lastMessageText: preview,
            lastMessageAt: messageDoc.createdAt,
            lastMessageSenderId: callerId,
          },
        },
        { returnDocument: "after" }
      ).exec()) ?? room;

    const message = toChatMessageDto(messageDoc);
    const [hydratedRoom] = await this.hydrateRooms([updatedRoom]);

    for (const pid of hydratedRoom.participantIds) {
      emitToUser(pid, "chat:message", {
        roomId: hydratedRoom.id,
        message,
        room: hydratedRoom,
      });
    }

    domainEventBus.publish({
      type: "chat.message_received",
      eventId: `chat.message:${message.id}`,
      workspaceId,
      actorId: callerId,
      occurredAt: new Date().toISOString(),
      payload: {
        roomId: hydratedRoom.id,
        messageId: message.id,
        senderId: callerId,
        participantIds: hydratedRoom.participantIds,
        content: message.content,
      },
    });

    return { message, room: hydratedRoom };
  }
}

export const chatService = new ChatService();
