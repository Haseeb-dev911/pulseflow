export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorEnvelope {
  success: false;
  message: string;
  code?: string;
  errors?: ApiErrorDetail[];
  debugError?: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors?: ApiErrorDetail[];

  constructor(
    message: string,
    status: number,
    code = "REQUEST_FAILED",
    errors?: ApiErrorDetail[]
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export interface ApiRequestOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Skip 401 refresh retry (used internally for auth endpoints). */
  skipRefresh?: boolean;
  /** Do not trigger global onSessionExpired callback on unrecoverable 401. */
  skipSessionExpiredHandler?: boolean;
}

const RAW_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api/v1";

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

const NO_REFRESH_PATHS = [
  "/auth/login",
  "/auth/refresh",
  "/auth/signup",
  "/auth/verify-email",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/resend-verification",
];

let inMemoryCsrfToken: string | null = null;
let csrfPromise: Promise<string | null> | null = null;
let refreshPromise: Promise<boolean> | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let sessionExpiredNotified = false;

function readCsrfCookieFallback(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)pf_csrf_token=([^;]+)/);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function setCsrfToken(token: string | null | undefined): void {
  if (token && token.trim().length > 0) {
    inMemoryCsrfToken = token.trim();
    sessionExpiredNotified = false;
  } else if (token === null) {
    inMemoryCsrfToken = null;
  }
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken ?? readCsrfCookieFallback();
}

export function setOnSessionExpired(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

export function resetSessionExpiredFlag(): void {
  sessionExpiredNotified = false;
}

function notifySessionExpired(): void {
  if (sessionExpiredNotified) return;
  sessionExpiredNotified = true;
  sessionExpiredHandler?.();
}

function normalizePath(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  const prefixed = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${prefixed}`;
}

function extractRoutePath(path: string): string {
  const withoutQuery = path.split("?")[0] ?? path;
  return withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
}

function shouldSkipRefresh(path: string): boolean {
  const route = extractRoutePath(path);
  return NO_REFRESH_PATHS.some(
    (prefix) => route === prefix || route.startsWith(`${prefix}/`)
  );
}

async function parseJsonSafe<T>(response: Response): Promise<T | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function ensureCsrfToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh) {
    const existing = getCsrfToken();
    if (existing) {
      inMemoryCsrfToken = existing;
      return existing;
    }
  }

  if (csrfPromise) {
    return csrfPromise;
  }

  csrfPromise = (async () => {
    const csrfUrl = normalizePath("/auth/csrf");
    const startedAt = performance.now();
    try {
      const response = await fetch(csrfUrl, {
        method: "GET",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      });
      const durationMs = Math.round(performance.now() - startedAt);
      const payload = await parseJsonSafe<
        ApiSuccessEnvelope<{ csrfToken?: string }> | ApiErrorEnvelope
      >(response);
      logApiConsole({
        method: "GET",
        url: csrfUrl,
        status: response.status,
        durationMs,
        ok: response.ok && Boolean(payload?.success),
        code: payload && !payload.success ? payload.code : undefined,
        errorText:
          payload && !payload.success
            ? payload.debugError ?? payload.message
            : undefined,
      });
      const token =
        payload && payload.success
          ? (payload.data?.csrfToken ?? readCsrfCookieFallback())
          : readCsrfCookieFallback();
      if (token) {
        inMemoryCsrfToken = token;
      }
      return token ?? null;
    } catch (err) {
      logApiConsole({
        method: "GET",
        url: csrfUrl,
        status: 0,
        durationMs: Math.round(performance.now() - startedAt),
        ok: false,
        code: "NETWORK_ERROR",
        errorText: err instanceof Error ? err.message : String(err),
      });
      return readCsrfCookieFallback();
    } finally {
      csrfPromise = null;
    }
  })();

  return csrfPromise;
}

async function performTokenRefresh(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const csrf = await ensureCsrfToken();
      const headers: Record<string, string> = {
        Accept: "application/json",
      };
      if (csrf) {
        headers["X-CSRF-Token"] = csrf;
      }

      const refreshUrl = normalizePath("/auth/refresh");
      const startedAt = performance.now();
      const response = await fetch(refreshUrl, {
        method: "POST",
        credentials: "include",
        headers,
      });
      const durationMs = Math.round(performance.now() - startedAt);

      const payload = await parseJsonSafe<
        ApiSuccessEnvelope<{ csrfToken?: string }> | ApiErrorEnvelope
      >(response);

      logApiConsole({
        method: "POST",
        url: refreshUrl,
        status: response.status,
        durationMs,
        ok: response.ok && Boolean(payload?.success),
        code: payload && !payload.success ? payload.code : undefined,
        errorText:
          payload && !payload.success
            ? payload.debugError ?? payload.message
            : undefined,
      });

      if (!response.ok || !payload || !payload.success) {
        setCsrfToken(null);
        return false;
      }

      if (payload.data?.csrfToken) {
        setCsrfToken(payload.data.csrfToken);
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const FRIENDLY_SERVER_ERROR_MESSAGE =
  "Oops, sorry! Something went wrong on our end. Your request failed — please try again.";
const FRIENDLY_NETWORK_ERROR_MESSAGE =
  "Oops, sorry! We couldn't reach the server. Please check your connection and try again.";

const TECHNICAL_ERROR_PATTERN =
  /retryWrites|Mongo|mongoose|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|querySrv|EAI_AGAIN|TypeError|ReferenceError|SyntaxError/i;

function logApiConsole(params: {
  method: string;
  url: string;
  status: number;
  durationMs: number;
  ok: boolean;
  code?: string;
  errorText?: string;
  friendlyMessage?: string;
  errors?: ApiErrorDetail[];
}): void {
  const { method, url, status, durationMs, ok, code, errorText, friendlyMessage, errors } =
    params;

  if (typeof window === "undefined") {
    if (ok) {
      console.log(`[API ${status}] ${method} ${url} (${durationMs}ms)`);
    } else {
      console.error(
        `[API ${status}] ${method} ${url} (${durationMs}ms) -> ${errorText ?? "Request failed"}`
      );
    }
    return;
  }

  const badgeBg = ok
    ? "#16a34a"
    : status >= 500 || status === 0
      ? "#dc2626"
      : "#d97706";
  const badgeStyle = `background:${badgeBg};color:#fff;font-weight:700;padding:1px 6px;border-radius:4px;`;
  const urlStyle = "color:#0ea5e9;font-weight:600;";
  const metaStyle = "color:#64748b;";

  if (ok) {
    console.log(
      `%cAPI ${status}%c ${method} %c${url}%c (${durationMs}ms)`,
      badgeStyle,
      "font-weight:700;",
      urlStyle,
      metaStyle
    );
    return;
  }

  if (status === 0) {
    console.warn(
      `%cAPI OFFLINE%c ${method} %c${url}%c (${durationMs}ms) — Backend server unreachable (${errorText ?? "Failed to fetch"})`,
      badgeStyle,
      "font-weight:700;",
      urlStyle,
      "color:#ef4444;font-weight:600;"
    );
    return;
  }

  console.error(
    `%cAPI ${status}%c ${method} %c${url}%c (${durationMs}ms) — ${errorText ?? "Request failed"}`,
    badgeStyle,
    "font-weight:700;",
    urlStyle,
    "color:#ef4444;font-weight:600;",
    {
      status,
      code,
      error: errorText,
      uiMessage: friendlyMessage,
      ...(errors ? { errors } : {}),
    }
  );
}

function toUserFriendlyErrorMessage(
  status: number,
  rawMessage?: string
): string {
  if (status >= 500 || status === 0) {
    return FRIENDLY_SERVER_ERROR_MESSAGE;
  }
  if (!rawMessage || TECHNICAL_ERROR_PATTERN.test(rawMessage)) {
    return "Oops, sorry! Your request failed. Please try again.";
  }
  return rawMessage;
}

async function executeRequest<T>(
  method: string,
  path: string,
  body: unknown,
  options: ApiRequestOptions = {},
  attempt = 0
): Promise<ApiSuccessEnvelope<T>> {
  const upperMethod = method.toUpperCase();
  const isMutating = upperMethod !== "GET" && upperMethod !== "HEAD";
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers ?? {}),
  };

  if (isMutating) {
    const csrf = await ensureCsrfToken(attempt > 0);
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
  }

  if (body !== undefined && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const requestUrl = normalizePath(path);
  const startedAt = performance.now();
  let response: Response;
  try {
    response = await fetch(requestUrl, {
      method: upperMethod,
      credentials: "include",
      headers,
      signal: options.signal,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  } catch (networkError) {
    if (
      networkError instanceof DOMException &&
      networkError.name === "AbortError"
    ) {
      throw networkError;
    }
    const rawNetworkErr =
      networkError instanceof Error
        ? networkError.message
        : String(networkError);
    logApiConsole({
      method: upperMethod,
      url: requestUrl,
      status: 0,
      durationMs: Math.round(performance.now() - startedAt),
      ok: false,
      code: "NETWORK_ERROR",
      errorText: rawNetworkErr,
      friendlyMessage: FRIENDLY_NETWORK_ERROR_MESSAGE,
    });
    throw new ApiError(FRIENDLY_NETWORK_ERROR_MESSAGE, 0, "NETWORK_ERROR");
  }

  const durationMs = Math.round(performance.now() - startedAt);
  const payload = await parseJsonSafe<
    ApiSuccessEnvelope<T> | ApiErrorEnvelope
  >(response);

  // Recover once from stale CSRF token on mutating calls
  if (
    response.status === 403 &&
    isMutating &&
    attempt === 0 &&
    payload &&
    !payload.success &&
    payload.code === "CSRF_INVALID"
  ) {
    logApiConsole({
      method: upperMethod,
      url: requestUrl,
      status: response.status,
      durationMs,
      ok: false,
      code: payload.code,
      errorText: "CSRF token refreshed; retrying request",
    });
    setCsrfToken(null);
    await ensureCsrfToken(true);
    return executeRequest<T>(method, path, body, options, attempt + 1);
  }

  if (
    response.status === 401 &&
    attempt === 0 &&
    !options.skipRefresh &&
    !shouldSkipRefresh(path)
  ) {
    const refreshed = await performTokenRefresh();
    if (refreshed) {
      return executeRequest<T>(method, path, body, options, attempt + 1);
    }

    if (!options.skipSessionExpiredHandler) {
      notifySessionExpired();
    }
  }

  if (!response.ok || !payload || !payload.success) {
    const errorPayload =
      payload && !payload.success ? payload : undefined;
    const rawMessage =
      errorPayload?.message ??
      (response.statusText || "Unexpected server error.");
    const fullErrorText = errorPayload?.debugError ?? rawMessage;
    const code = errorPayload?.code ?? `HTTP_${response.status}`;
    const userMessage = toUserFriendlyErrorMessage(response.status, rawMessage);

    logApiConsole({
      method: upperMethod,
      url: requestUrl,
      status: response.status,
      durationMs,
      ok: false,
      code,
      errorText: fullErrorText,
      friendlyMessage: userMessage,
      errors: errorPayload?.errors,
    });

    throw new ApiError(
      userMessage,
      response.status,
      code,
      errorPayload?.errors
    );
  }

  logApiConsole({
    method: upperMethod,
    url: requestUrl,
    status: response.status,
    durationMs,
    ok: true,
  });

  // Keep in-memory CSRF token synced whenever auth endpoints return it
  const maybeData = payload.data as { csrfToken?: string } | null | undefined;
  if (maybeData && typeof maybeData === "object" && maybeData.csrfToken) {
    setCsrfToken(maybeData.csrfToken);
  }

  return payload;
}

export function buildQueryString(
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!params) return "";
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    searchParams.set(key, String(value));
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

export function getAttachmentDownloadUrl(
  workspaceId: string,
  attachmentId: string
): string {
  return normalizePath(
    `/workspaces/${workspaceId}/attachments/${attachmentId}/download`
  );
}

export const apiClient = {
  setCsrfToken,
  getCsrfToken,
  setOnSessionExpired,
  resetSessionExpiredFlag,

  async get<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    const envelope = await executeRequest<T>("GET", path, undefined, options);
    return envelope.data;
  },

  async getWithMeta<T>(
    path: string,
    options?: ApiRequestOptions
  ): Promise<{ data: T; meta?: PaginationMeta }> {
    const envelope = await executeRequest<T>("GET", path, undefined, options);
    return { data: envelope.data, meta: envelope.meta };
  },

  async post<T>(
    path: string,
    body?: unknown,
    options?: ApiRequestOptions
  ): Promise<T> {
    const envelope = await executeRequest<T>("POST", path, body, options);
    return envelope.data;
  },

  async patch<T>(
    path: string,
    body?: unknown,
    options?: ApiRequestOptions
  ): Promise<T> {
    const envelope = await executeRequest<T>("PATCH", path, body, options);
    return envelope.data;
  },

  async put<T>(
    path: string,
    body?: unknown,
    options?: ApiRequestOptions
  ): Promise<T> {
    const envelope = await executeRequest<T>("PUT", path, body, options);
    return envelope.data;
  },

  async delete<T = null>(
    path: string,
    body?: unknown,
    options?: ApiRequestOptions
  ): Promise<T> {
    const envelope = await executeRequest<T>("DELETE", path, body, options);
    return envelope.data;
  },

  async uploadFile<T>(
    path: string,
    file: File,
    fieldName = "file",
    extraFields?: Record<string, string>,
    options?: ApiRequestOptions
  ): Promise<T> {
    const formData = new FormData();
    formData.append(fieldName, file);
    if (extraFields) {
      for (const [key, value] of Object.entries(extraFields)) {
        formData.append(key, value);
      }
    }
    const envelope = await executeRequest<T>(
      "POST",
      path,
      formData,
      options
    );
    return envelope.data;
  },
};
