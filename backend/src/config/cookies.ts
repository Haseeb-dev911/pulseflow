import type { CookieOptions, Response } from "express";
import { env, isProd, parseDurationToMs } from "./env.js";

export const COOKIE_NAMES = {
  ACCESS_TOKEN: "pf_access_token",
  REFRESH_TOKEN: "pf_refresh_token",
  CSRF_TOKEN: "pf_csrf_token",
} as const;

export const ACCESS_TOKEN_TTL_MS = parseDurationToMs(
  env.JWT_ACCESS_EXPIRES_IN,
  15 * 60 * 1000
);

export const REFRESH_TOKEN_TTL_MS = parseDurationToMs(
  env.JWT_REFRESH_EXPIRES_IN,
  7 * 24 * 60 * 60 * 1000
);

const cookieSameSite = env.COOKIE_SAME_SITE;
const cookieSecure = isProd || cookieSameSite === "none";

export function getAccessCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: "/",
    maxAge: ACCESS_TOKEN_TTL_MS,
  };
}

export function getRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: "/api/v1/auth",
    maxAge: REFRESH_TOKEN_TTL_MS,
  };
}

export function getCsrfCookieOptions(): CookieOptions {
  return {
    httpOnly: false,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: "/",
    maxAge: REFRESH_TOKEN_TTL_MS,
  };
}

export function setAuthCookies(
  res: Response,
  tokens: {
    accessToken: string;
    refreshToken: string;
    csrfToken: string;
  }
): void {
  res.cookie(
    COOKIE_NAMES.ACCESS_TOKEN,
    tokens.accessToken,
    getAccessCookieOptions()
  );
  res.cookie(
    COOKIE_NAMES.REFRESH_TOKEN,
    tokens.refreshToken,
    getRefreshCookieOptions()
  );
  res.cookie(
    COOKIE_NAMES.CSRF_TOKEN,
    tokens.csrfToken,
    getCsrfCookieOptions()
  );
}

export function setCsrfCookie(res: Response, csrfToken: string): void {
  res.cookie(COOKIE_NAMES.CSRF_TOKEN, csrfToken, getCsrfCookieOptions());
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(COOKIE_NAMES.ACCESS_TOKEN, {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: "/",
  });
  res.clearCookie(COOKIE_NAMES.REFRESH_TOKEN, {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: "/api/v1/auth",
  });
  res.clearCookie(COOKIE_NAMES.CSRF_TOKEN, {
    httpOnly: false,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: "/",
  });
}
