import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { sendPaginated, sendSuccess } from "../../shared/utils/response.js";
import { membershipService } from "./membership.service.js";
import type {
  ListMembersQueryDto,
  UpdateMemberDto,
} from "./membership.validation.js";

export async function listMembersController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListMembersQueryDto>(req);
    const { items, meta } = await membershipService.listMembers(
      req.workspace!.id,
      query
    );
    sendPaginated(res, items, meta, "Workspace members retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateMemberController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { memberId } = getValidatedParams<{
      workspaceId: string;
      memberId: string;
    }>(req);
    const body = getValidatedBody<UpdateMemberDto>(req);
    const member = await membershipService.updateMember(
      req.workspace!.id,
      req.user!.id,
      memberId,
      body,
      req.membership!
    );
    sendSuccess(res, { member }, "Workspace member updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function removeMemberController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { memberId } = getValidatedParams<{
      workspaceId: string;
      memberId: string;
    }>(req);
    await membershipService.removeMember(
      req.workspace!.id,
      req.user!.id,
      memberId
    );
    sendSuccess(res, null, "Workspace member removed successfully.");
  } catch (err) {
    next(err);
  }
}
