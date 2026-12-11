import type { NextFunction, Request, Response } from "express";
import { getValidatedBody } from "../../middleware/validate.js";
import { sendSuccess } from "../../shared/utils/response.js";
import { userService } from "./user.service.js";
import type { UpdateMeDto } from "./user.validation.js";

export async function updateMeController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<UpdateMeDto>(req);
    const user = await userService.updateMe(req.user!.id, body);
    sendSuccess(res, { user }, "Profile updated successfully.");
  } catch (err) {
    next(err);
  }
}
