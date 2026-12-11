import type { NextFunction, Request, Response } from "express";
import { getValidatedBody, getValidatedQuery } from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { chatService } from "./chat.service.js";
import type {
  CreateDirectRoomDto,
  ListChatMessagesQueryDto,
  SendChatMessageDto,
} from "./chat.validation.js";

export async function listChatRoomsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rooms = await chatService.listRooms(
      req.workspace!.id,
      req.user!.id
    );
    sendSuccess(res, { rooms }, "Chat rooms retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createDirectChatRoomController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateDirectRoomDto>(req);
    const room = await chatService.getOrCreateDirectRoom(
      req.workspace!.id,
      req.user!.id,
      body.targetUserId
    );
    sendCreated(res, { room }, "Conversation room ready.");
  } catch (err) {
    next(err);
  }
}

export async function listChatMessagesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListChatMessagesQueryDto>(req);
    const messages = await chatService.listMessages(
      req.workspace!.id,
      String(req.params.roomId),
      req.user!.id,
      query.limit
    );
    sendSuccess(res, { messages }, "Messages retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function sendChatMessageController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<SendChatMessageDto>(req);
    const result = await chatService.sendMessage(
      req.workspace!.id,
      String(req.params.roomId),
      req.user!.id,
      body.content
    );
    sendCreated(res, result, "Message sent.");
  } catch (err) {
    next(err);
  }
}
