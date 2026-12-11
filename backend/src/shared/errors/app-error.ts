export enum ErrorCode {
  VALIDATION_ERROR = "VALIDATION_ERROR",
  BAD_REQUEST = "BAD_REQUEST",
  UNAUTHORIZED = "UNAUTHORIZED",
  TOKEN_EXPIRED = "TOKEN_EXPIRED",
  REFRESH_INVALID = "REFRESH_INVALID",
  TOKEN_REUSE_DETECTED = "TOKEN_REUSE_DETECTED",
  CSRF_INVALID = "CSRF_INVALID",
  FORBIDDEN = "FORBIDDEN",
  EMAIL_NOT_VERIFIED = "EMAIL_NOT_VERIFIED",
  ACCOUNT_SUSPENDED = "ACCOUNT_SUSPENDED",
  NOT_FOUND = "NOT_FOUND",
  CONFLICT = "CONFLICT",
  EMAIL_EXISTS = "EMAIL_EXISTS",
  ALREADY_MEMBER = "ALREADY_MEMBER",
  SLUG_EXISTS = "SLUG_EXISTS",
  ACTIVE_TIMER_EXISTS = "ACTIVE_TIMER_EXISTS",
  DEPENDENCY_CYCLE_DETECTED = "DEPENDENCY_CYCLE_DETECTED",
  CROSS_TENANT_REFERENCE = "CROSS_TENANT_REFERENCE",
  PAYLOAD_TOO_LARGE = "PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE = "UNSUPPORTED_MEDIA_TYPE",
  RATE_LIMIT_EXCEEDED = "RATE_LIMIT_EXCEEDED",
  INTERNAL_ERROR = "INTERNAL_ERROR",
}

export interface ErrorDetail {
  field?: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly errors?: ErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode = 500,
    code: ErrorCode = ErrorCode.INTERNAL_ERROR,
    errors?: ErrorDetail[]
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(
    message: string,
    code: ErrorCode = ErrorCode.BAD_REQUEST,
    errors?: ErrorDetail[]
  ): AppError {
    return new AppError(message, 400, code, errors);
  }

  static validation(message = "Validation failed.", errors?: ErrorDetail[]): AppError {
    return new AppError(message, 400, ErrorCode.VALIDATION_ERROR, errors);
  }

  static unauthorized(
    message = "Authentication required.",
    code: ErrorCode = ErrorCode.UNAUTHORIZED
  ): AppError {
    return new AppError(message, 401, code);
  }

  static forbidden(
    message = "You do not have permission to perform this action.",
    code: ErrorCode = ErrorCode.FORBIDDEN
  ): AppError {
    return new AppError(message, 403, code);
  }

  static notFound(message = "Resource not found."): AppError {
    return new AppError(message, 404, ErrorCode.NOT_FOUND);
  }

  static conflict(
    message: string,
    code: ErrorCode = ErrorCode.CONFLICT
  ): AppError {
    return new AppError(message, 409, code);
  }

  static tooManyRequests(
    message = "Too many requests. Please try again later."
  ): AppError {
    return new AppError(message, 429, ErrorCode.RATE_LIMIT_EXCEEDED);
  }

  static internal(message = "Internal server error."): AppError {
    return new AppError(message, 500, ErrorCode.INTERNAL_ERROR);
  }
}
