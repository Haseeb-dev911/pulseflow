import crypto from "node:crypto";
import type { Express } from "express";
import request, { type Response, type Test } from "supertest";
import { createApp } from "../../src/app.js";
import { COOKIE_NAMES } from "../../src/config/cookies.js";

export interface CreateAgentOptions {
  app?: Express;
  bypassRateLimit?: boolean;
  rateLimitKey?: string;
}

function extractCookieValue(
  setCookieHeaders: string[] | string | undefined,
  cookieName: string
): string | null | undefined {
  if (!setCookieHeaders) return undefined;
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : [setCookieHeaders];

  for (const raw of list) {
    const firstPart = raw.split(";")[0];
    if (!firstPart) continue;
    const eqIndex = firstPart.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = firstPart.slice(0, eqIndex).trim();
    if (name !== cookieName) continue;
    const val = decodeURIComponent(firstPart.slice(eqIndex + 1).trim());
    if (!val || raw.toLowerCase().includes("expires=thu, 01 jan 1970")) {
      return null;
    }
    return val;
  }

  return undefined;
}

export class TestAgent {
  public readonly raw: ReturnType<typeof request.agent>;
  private csrfToken: string | null = null;
  private autoAttachCsrf = true;
  private readonly bypassRateLimit: boolean;
  private readonly rateLimitKey: string;

  constructor(options: CreateAgentOptions = {}) {
    const app = options.app ?? createApp();
    this.raw = request.agent(app);
    this.bypassRateLimit = options.bypassRateLimit ?? true;
    this.rateLimitKey = options.rateLimitKey ?? crypto.randomUUID();
  }

  getCsrfToken(): string | null {
    return this.csrfToken;
  }

  setCsrfToken(token: string | null): void {
    this.csrfToken = token;
  }

  setAutoAttachCsrf(enabled: boolean): void {
    this.autoAttachCsrf = enabled;
  }

  async primeCsrf(): Promise<string> {
    const res = await this.get("/api/v1/auth/csrf");
    const token = res.body?.data?.csrfToken as string | undefined;
    if (token) {
      this.csrfToken = token;
    }
    if (!this.csrfToken) {
      throw new Error("Failed to obtain CSRF token from /api/v1/auth/csrf");
    }
    return this.csrfToken;
  }

  private configureRequest(req: Test, isMutating: boolean): Test {
    if (this.bypassRateLimit) {
      req.set("x-rate-limit-bypass", "1");
    } else {
      req.set("x-test-rate-limit-key", this.rateLimitKey);
    }

    if (isMutating && this.autoAttachCsrf && this.csrfToken) {
      req.set("X-CSRF-Token", this.csrfToken);
    }

    req.on("response", (res: Response) => {
      const setCookies = res.headers?.["set-cookie"];
      const parsedCsrf = extractCookieValue(
        setCookies,
        COOKIE_NAMES.CSRF_TOKEN
      );
      if (parsedCsrf === null) {
        this.csrfToken = null;
      } else if (typeof parsedCsrf === "string" && parsedCsrf.length > 0) {
        this.csrfToken = parsedCsrf;
      }
    });

    return req;
  }

  get(url: string): Test {
    return this.configureRequest(this.raw.get(url), false);
  }

  head(url: string): Test {
    return this.configureRequest(this.raw.head(url), false);
  }

  post(url: string): Test {
    return this.configureRequest(this.raw.post(url), true);
  }

  put(url: string): Test {
    return this.configureRequest(this.raw.put(url), true);
  }

  patch(url: string): Test {
    return this.configureRequest(this.raw.patch(url), true);
  }

  delete(url: string): Test {
    return this.configureRequest(this.raw.delete(url), true);
  }
}

export function createAgent(options: CreateAgentOptions = {}): TestAgent {
  return new TestAgent(options);
}
