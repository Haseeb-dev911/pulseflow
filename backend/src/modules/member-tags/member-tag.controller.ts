import type { NextFunction, Request, Response } from "express";
import { getValidatedBody, getValidatedParams } from "../../middleware/validate.js";
import { sendSuccess } from "../../shared/utils/response.js";
import { memberTagService } from "./member-tag.service.js";
import type {
  CreateMemberTagDto,
  UpdateMemberTagDto,
} from "./member-tag.validation.js";

export async function listMemberTagsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tags = await memberTagService.listTags(req.workspace!.id);
    sendSuccess(res, { tags }, "Member tags retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createMemberTagController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateMemberTagDto>(req);
    const tag = await memberTagService.createTag(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendSuccess(res, { tag }, "Member tag created successfully.", 201);
  } catch (err) {
    next(err);
  }
}

export async function updateMemberTagController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tagId } = getValidatedParams<{
      workspaceId: string;
      tagId: string;
    }>(req);
    const body = getValidatedBody<UpdateMemberTagDto>(req);
    const tag = await memberTagService.updateTag(
      req.workspace!.id,
      req.user!.id,
      tagId,
      body
    );
    sendSuccess(res, { tag }, "Member tag updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteMemberTagController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tagId } = getValidatedParams<{
      workspaceId: string;
      tagId: string;
    }>(req);
    await memberTagService.deleteTag(
      req.workspace!.id,
      req.user!.id,
      tagId
    );
    sendSuccess(res, null, "Member tag deleted successfully.");
  } catch (err) {
    next(err);
  }
}
