import type { PaginationMeta } from "../types/api-response.js";
import type { PaginationQuery } from "../types/common.js";

export interface RawPaginationInput {
  page?: number | string;
  limit?: number | string;
}

export function parsePagination(
  query: RawPaginationInput = {},
  defaultLimit = 20,
  maxLimit = 100
): PaginationQuery {
  const parsedPage = Number(query.page);
  const page =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const parsedLimit = Number(query.limit);
  const rawLimit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.floor(parsedLimit)
      : defaultLimit;
  const limit = Math.min(rawLimit, maxLimit);
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number
): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / limit);
  return {
    page,
    limit,
    total: safeTotal,
    totalPages,
  };
}
