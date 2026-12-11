import { describe, expect, it } from "vitest";
import {
  generateNumericOtp,
  generateRandomToken,
  maskEmail,
  sha256,
  timingSafeCompare,
} from "../../src/shared/utils/crypto.js";

describe("Crypto Utilities (Unit)", () => {
  it("produces deterministic lowercase 64-char hex SHA-256 hashes", () => {
    const h1 = sha256("pulseflow-secret-token");
    const h2 = sha256("pulseflow-secret-token");
    const h3 = sha256("different-token");

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
  });

  it("generates unique CSPRNG hex tokens of expected length", () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const tok = generateRandomToken(32);
      expect(tok).toMatch(/^[a-f0-9]{64}$/);
      tokens.add(tok);
    }
    expect(tokens.size).toBe(50);

    expect(generateRandomToken(48)).toHaveLength(96);
  });

  it("generates zero-padded numeric OTP codes", () => {
    for (let i = 0; i < 30; i += 1) {
      const otp = generateNumericOtp(6);
      expect(otp).toMatch(/^\d{6}$/);
    }
  });

  it("performs timing-safe string comparison", () => {
    expect(timingSafeCompare("abc123", "abc123")).toBe(true);
    expect(timingSafeCompare("abc123", "abc124")).toBe(false);
    expect(timingSafeCompare("short", "longer-string")).toBe(false);
    expect(timingSafeCompare("", "")).toBe(true);
  });

  it("masks email addresses safely for public preview", () => {
    expect(maskEmail("alice@example.com")).toBe("a***e@example.com");
    expect(maskEmail("ab@example.com")).toBe("a*@example.com");
    expect(maskEmail("a@example.com")).toBe("a***@example.com");
    expect(maskEmail("invalid")).toBe("***");
  });
});
