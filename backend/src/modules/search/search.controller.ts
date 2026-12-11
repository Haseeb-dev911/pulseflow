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
    const results = await searchService.searchWorkspace(
      req.workspace!.id,
      req.user!.id,
      req.membership!.role,
      query
    );
    sendSuccess(res, results, "Search completed successfully.");
  } catch (error) {
    next(error);
  }
}
