import type { ErrorCode, ErrorDetail } from "../errors/app-error.js";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  code: ErrorCode | string;
  errors?: ErrorDetail[];
  debugError?: string;
}
