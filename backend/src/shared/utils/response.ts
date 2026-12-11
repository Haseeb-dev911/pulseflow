import type { Response } from "express";
import type {
  ApiSuccessResponse,
  PaginationMeta,
} from "../types/api-response.js";

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = "Success.",
  statusCode = 200,
  meta?: PaginationMeta
): Response<ApiSuccessResponse<T>> {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    message,
    data,
  };

  if (meta) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

export function sendCreated<T>(
  res: Response,
  data: T,
  message = "Resource created successfully."
): Response<ApiSuccessResponse<T>> {
  return sendSuccess(res, data, message, 201);
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  meta: PaginationMeta,
  message = "Resources retrieved successfully."
): Response<ApiSuccessResponse<T[]>> {
  return sendSuccess(res, data, message, 200, meta);
}
