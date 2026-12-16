import type { NextFunction, Request, Response } from "express";
import { getValidatedQuery } from "../../middleware/validate.js";
import { sendSuccess } from "../../shared/utils/response.js";
import { searchService } from "./search.service.js";
import type { SearchQueryDto } from "./search.validation.js";

export async function searchWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<SearchQueryDto>(req);
    const { result, meta } = await searchService.searchWorkspace(
      req.workspace!.id,
      req.user!.id,
      req.membership!,
      query
    );
    sendSuccess(res, result, "Search completed successfully.", 200, meta);
  } catch (error) {
    next(error);
  }
}
