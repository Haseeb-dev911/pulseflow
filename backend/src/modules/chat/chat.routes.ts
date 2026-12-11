import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createDirectChatRoomController,
  listChatMessagesController,
  listChatRoomsController,
  sendChatMessageController,
} from "./chat.controller.js";
import {
  chatRoomParamsSchema,
  chatWorkspaceParamsSchema,
  createDirectRoomSchema,
  listChatMessagesQuerySchema,
  sendChatMessageSchema,
} from "./chat.validation.js";

export const chatRouter = Router({ mergeParams: true });

chatRouter.get(
  "/rooms",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({ params: chatWorkspaceParamsSchema }),
  listChatRoomsController
);

chatRouter.post(
  "/rooms/direct",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: chatWorkspaceParamsSchema,
    body: createDirectRoomSchema,
  }),
  createDirectChatRoomController
);

chatRouter.get(
  "/rooms/:roomId/messages",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: chatRoomParamsSchema,
    query: listChatMessagesQuerySchema,
  }),
  listChatMessagesController
);

chatRouter.post(
  "/rooms/:roomId/messages",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: chatRoomParamsSchema,
    body: sendChatMessageSchema,
  }),
  sendChatMessageController
);
