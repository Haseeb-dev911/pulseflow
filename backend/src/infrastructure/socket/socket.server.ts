import type { Server as HttpServer } from "node:http";
import jwt from "jsonwebtoken";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { COOKIE_NAMES } from "../../config/cookies.js";
import { getAllowedOrigins } from "../../config/cors.js";
import { env, isTest } from "../../config/env.js";
import { ChatRoomModel } from "../../modules/chat/chat-room.model.js";
import { chatService } from "../../modules/chat/chat.service.js";
import { documentService } from "../../modules/documents/document.service.js";
import { membershipRepository } from "../../modules/memberships/membership.repository.js";
import { whiteboardService } from "../../modules/whiteboards/whiteboard.service.js";
import { hasPermission } from "../../shared/constants/rbac.js";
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

export function docRoomChannel(docId: string): string {
  return `doc:${docId}`;
}

export function whiteboardRoomChannel(boardId: string): string {
  return `whiteboard:${boardId}`;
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
        const room = await ChatRoomModel.findOne({
          _id: roomId,
          participantIds: userId,
        })
          .select({ workspaceId: 1 })
          .lean()
          .exec();
        if (!room) return;
        const membership = await membershipRepository.findActiveMembership(
          room.workspaceId.toString(),
          userId
        );
        if (membership) {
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
            .select({ workspaceId: 1 })
            .lean()
            .exec();
          if (!room) return;
          const membership = await membershipRepository.findActiveMembership(
            room.workspaceId.toString(),
            userId
          );
          if (!membership) return;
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

          const membership = await membershipRepository.findActiveMembership(
            payload.workspaceId,
            userId
          );
          if (!membership || !hasPermission(membership, "workspace:view")) {
            ack?.({ success: false, message: "Permission denied." });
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
          logger.warn(
            {
              userId,
              workspaceId:
                typeof payload?.workspaceId === "string"
                  ? payload.workspaceId
                  : undefined,
              roomId:
                typeof payload?.roomId === "string" ? payload.roomId : undefined,
              err: err instanceof Error ? err.message : String(err),
            },
            "Socket chat:send failed"
          );
          ack?.({
            success: false,
            message:
              "Oops, sorry! Could not send your message. Please try again.",
          });
        }
      }
    );

    // ---- Docs real-time collaboration ----
    socket.on(
      "doc:join",
      async (
        payload: { workspaceId?: unknown; docId?: unknown },
        ack?: (res: { success: boolean; message?: string }) => void
      ) => {
        if (
          typeof payload?.workspaceId !== "string" ||
          typeof payload?.docId !== "string" ||
          !payload.workspaceId.trim() ||
          !payload.docId.trim()
        ) {
          ack?.({ success: false, message: "Invalid document room payload." });
          return;
        }
        try {
          const membership = await membershipRepository.findActiveMembership(
            payload.workspaceId,
            userId
          );
          if (!membership || !hasPermission(membership, "doc:view")) {
            ack?.({ success: false, message: "Permission denied." });
            return;
          }
          const canManageWorkspace = hasPermission(
            membership,
            "workspace:manage"
          );
          await documentService.assertCanAccessDocById(
            payload.workspaceId,
            userId,
            canManageWorkspace,
            payload.docId
          );
          await socket.join(docRoomChannel(payload.docId));
          socket.to(docRoomChannel(payload.docId)).emit("doc:presence", {
            docId: payload.docId,
            userId,
            userName: (socket.data.userName as string) || "Collaborator",
            status: "joined",
          });
          ack?.({ success: true });
        } catch {
          ack?.({ success: false, message: "Unable to join document room." });
        }
      }
    );

    socket.on("doc:leave", async (docId: unknown) => {
      if (typeof docId !== "string" || !docId.trim()) return;
      await socket.leave(docRoomChannel(docId));
      socket.to(docRoomChannel(docId)).emit("doc:presence", {
        docId,
        userId,
        userName: (socket.data.userName as string) || "Collaborator",
        status: "left",
      });
    });

    socket.on(
      "doc:sync",
      async (payload: {
        workspaceId?: unknown;
        docId?: unknown;
        content?: unknown;
        title?: unknown;
      }) => {
        if (
          typeof payload?.workspaceId !== "string" ||
          typeof payload?.docId !== "string" ||
          !socket.rooms.has(docRoomChannel(payload.docId))
        ) {
          return;
        }
        try {
          const membership = await membershipRepository.findActiveMembership(
            payload.workspaceId,
            userId
          );
          if (!membership || !hasPermission(membership, "doc:edit")) {
            return;
          }
          socket.to(docRoomChannel(payload.docId)).emit("doc:synced", {
            docId: payload.docId,
            userId,
            userName: (socket.data.userName as string) || "Collaborator",
            ...(typeof payload.content === "string"
              ? { content: payload.content }
              : {}),
            ...(typeof payload.title === "string"
              ? { title: payload.title }
              : {}),
            sentAt: new Date().toISOString(),
          });
        } catch {
          // ignore sync telemetry errors
        }
      }
    );

    // ---- Whiteboards real-time collaboration ----
    socket.on(
      "whiteboard:join",
      async (
        payload: { workspaceId?: unknown; boardId?: unknown },
        ack?: (res: { success: boolean; message?: string }) => void
      ) => {
        if (
          typeof payload?.workspaceId !== "string" ||
          typeof payload?.boardId !== "string" ||
          !payload.workspaceId.trim() ||
          !payload.boardId.trim()
        ) {
          ack?.({ success: false, message: "Invalid whiteboard payload." });
          return;
        }
        try {
          const membership = await membershipRepository.findActiveMembership(
            payload.workspaceId,
            userId
          );
          if (!membership || !hasPermission(membership, "doc:view")) {
            ack?.({ success: false, message: "Permission denied." });
            return;
          }
          const canManageWorkspace = hasPermission(
            membership,
            "workspace:manage"
          );
          await whiteboardService.assertCanAccessBoardById(
            payload.workspaceId,
            userId,
            canManageWorkspace,
            payload.boardId
          );
          await socket.join(whiteboardRoomChannel(payload.boardId));
          socket
            .to(whiteboardRoomChannel(payload.boardId))
            .emit("whiteboard:presence", {
              boardId: payload.boardId,
              userId,
              userName: (socket.data.userName as string) || "Collaborator",
              status: "joined",
            });
          ack?.({ success: true });
        } catch {
          ack?.({ success: false, message: "Unable to join whiteboard room." });
        }
      }
    );

    socket.on("whiteboard:leave", async (boardId: unknown) => {
      if (typeof boardId !== "string" || !boardId.trim()) return;
      await socket.leave(whiteboardRoomChannel(boardId));
      socket.to(whiteboardRoomChannel(boardId)).emit("whiteboard:presence", {
        boardId,
        userId,
        userName: (socket.data.userName as string) || "Collaborator",
        status: "left",
      });
    });

    socket.on(
      "whiteboard:cursor",
      (payload: { boardId?: unknown; x?: unknown; y?: unknown }) => {
        if (
          typeof payload?.boardId !== "string" ||
          typeof payload?.x !== "number" ||
          typeof payload?.y !== "number" ||
          !socket.rooms.has(whiteboardRoomChannel(payload.boardId))
        ) {
          return;
        }
        socket
          .to(whiteboardRoomChannel(payload.boardId))
          .emit("whiteboard:cursor", {
            boardId: payload.boardId,
            userId,
            userName: (socket.data.userName as string) || "Collaborator",
            x: payload.x,
            y: payload.y,
          });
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
