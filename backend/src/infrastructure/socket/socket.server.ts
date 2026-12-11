import type { Server as HttpServer } from "node:http";
import jwt from "jsonwebtoken";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { COOKIE_NAMES } from "../../config/cookies.js";
import { getAllowedOrigins } from "../../config/cors.js";
import { env, isTest } from "../../config/env.js";
import { ChatRoomModel } from "../../modules/chat/chat-room.model.js";
import { chatService } from "../../modules/chat/chat.service.js";
import { membershipRepository } from "../../modules/memberships/membership.repository.js";
import { getTenantResolvers } from "../../shared/context/tenant-resolver.js";
import { logger } from "../logging/logger.js";

let ioInstance: SocketIOServer | null = null;

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function extractSocketAccessToken(socket: Socket): string | null {
  const cookies = parseCookieHeader(socket.handshake.headers.cookie);
  const cookieToken = cookies[COOKIE_NAMES.ACCESS_TOKEN];
  if (cookieToken && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim().length > 0) {
    return authToken.trim();
  }

  const authHeader = socket.handshake.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }

  return null;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function workspaceRoom(workspaceId: string): string {
  return `workspace:${workspaceId}`;
}

export function chatRoomChannel(roomId: string): string {
  return `chat:${roomId}`;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}

export function emitToUser(
  userId: string,
  event: string,
  payload: unknown
): void {
  if (!ioInstance || !userId) return;
  ioInstance.to(userRoom(userId)).emit(event, payload);
}

export function emitToWorkspace(
  workspaceId: string,
  event: string,
  payload: unknown
): void {
  if (!ioInstance || !workspaceId) return;
  ioInstance.to(workspaceRoom(workspaceId)).emit(event, payload);
}

export function emitToChatRoom(
  roomId: string,
  event: string,
  payload: unknown
): void {
  if (!ioInstance || !roomId) return;
  ioInstance.to(chatRoomChannel(roomId)).emit(event, payload);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  if (ioInstance) {
    return ioInstance;
  }

  const allowedOrigins = getAllowedOrigins();

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin not allowed by Socket.IO CORS."));
      },
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  io.use(async (socket, next) => {
    try {
      const token = extractSocketAccessToken(socket);
      if (!token) {
        next(new Error("Authentication required."));
        return;
      }

      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      if (
        typeof decoded !== "object" ||
        decoded === null ||
        decoded.type !== "access" ||
        typeof decoded.sub !== "string" ||
        !decoded.sub
      ) {
        next(new Error("Invalid access token."));
        return;
      }

      const user = await getTenantResolvers().findUserById(decoded.sub);
      if (!user || user.status === "SUSPENDED") {
        next(new Error("User account unavailable."));
        return;
      }

      socket.data.userId = user.id;
      socket.data.userName = user.name;
      next();
    } catch (err) {
      if (!isTest) {
        logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          "Socket authentication rejected"
        );
      }
      next(new Error("Authentication failed."));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.data.userId as string;
    await socket.join(userRoom(userId));

    try {
      const memberships = await membershipRepository.findActiveByUser(userId);
      for (const m of memberships) {
        await socket.join(workspaceRoom(m.workspaceId.toString()));
      }
    } catch (err) {
      logger.warn(
        { userId, err: err instanceof Error ? err.message : String(err) },
        "Failed to auto-join workspace socket rooms"
      );
    }

    socket.on("workspace:join", async (workspaceId: unknown) => {
      if (typeof workspaceId !== "string" || !workspaceId.trim()) return;
      try {
        const membership = await membershipRepository.findActiveMembership(
          workspaceId,
          userId
        );
        if (membership) {
          await socket.join(workspaceRoom(workspaceId));
        }
      } catch (err) {
        logger.warn(
          { userId, workspaceId, err: err instanceof Error ? err.message : String(err) },
          "Failed workspace:join"
        );
      }
    });

    socket.on("chat:join", async (roomId: unknown) => {
      if (typeof roomId !== "string" || !roomId.trim()) return;
      try {
        const isParticipant = await ChatRoomModel.exists({
          _id: roomId,
          participantIds: userId,
        });
        if (isParticipant) {
          await socket.join(chatRoomChannel(roomId));
        }
      } catch (err) {
        logger.warn(
          { userId, roomId, err: err instanceof Error ? err.message : String(err) },
          "Failed chat:join"
        );
      }
    });

    socket.on("chat:leave", async (roomId: unknown) => {
      if (typeof roomId !== "string" || !roomId.trim()) return;
      await socket.leave(chatRoomChannel(roomId));
    });

    socket.on(
      "chat:typing",
      async (payload: { roomId?: unknown; isTyping?: unknown }) => {
        if (typeof payload?.roomId !== "string" || !payload.roomId.trim()) {
          return;
        }
        try {
          const room = await ChatRoomModel.findOne({
            _id: payload.roomId,
            participantIds: userId,
          })
            .lean()
            .exec();
          if (!room) return;
          socket.to(chatRoomChannel(payload.roomId)).emit("chat:typing", {
            roomId: payload.roomId,
            userId,
            isTyping: Boolean(payload.isTyping),
          });
        } catch {
          // ignore typing telemetry errors
        }
      }
    );

    socket.on(
      "chat:send",
      async (
        payload: { workspaceId?: unknown; roomId?: unknown; content?: unknown },
        ack?: (res: { success: boolean; data?: unknown; message?: string }) => void
      ) => {
        try {
          if (
            typeof payload?.workspaceId !== "string" ||
            typeof payload?.roomId !== "string" ||
            typeof payload?.content !== "string"
          ) {
            ack?.({ success: false, message: "Invalid message payload." });
            return;
          }

          const result = await chatService.sendMessage(
            payload.workspaceId,
            payload.roomId,
            userId,
            payload.content
          );
          ack?.({ success: true, data: result });
        } catch (err) {
          console.error("[SOCKET CHAT ERROR]", err);
          ack?.({
            success: false,
            message:
              "Oops, sorry! Could not send your message. Please try again.",
          });
        }
      }
    );
  });

  ioInstance = io;
  logger.info("Socket.IO real-time server initialized");
  return io;
}

export async function closeSocketServer(): Promise<void> {
  if (!ioInstance) return;
  await new Promise<void>((resolve) => {
    ioInstance?.close(() => resolve());
  });
  ioInstance = null;
}
