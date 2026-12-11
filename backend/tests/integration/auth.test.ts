import { describe, expect, it } from "vitest";
import { COOKIE_NAMES } from "../../src/config/cookies.js";
import { getTestEmailOutbox } from "../../src/infrastructure/email/email.service.js";
import { UserModel } from "../../src/modules/users/user.model.js";
import {
  extractResetToken,
  extractVerificationData,
  findLatestEmailTo,
  nextEmail,
} from "../helpers/factories.js";
import { createAgent } from "../helpers/test-client.js";

function extractCookieFromSetCookie(
  headers: string[] | string | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const list = Array.isArray(headers) ? headers : [headers];
  for (const raw of list) {
    const first = raw.split(";")[0];
    if (!first) continue;
    const idx = first.indexOf("=");
    if (idx <= 0) continue;
    if (first.slice(0, idx).trim() === name) {
      return decodeURIComponent(first.slice(idx + 1).trim());
    }
  }
  return undefined;
}

describe("Auth Integration", () => {
  it("supports signup, blocks unverified login (403), verifies via 6-digit code, and returns /auth/me", async () => {
    const agent = createAgent();
    const email = nextEmail("auth-code");
    const password = "Password123!";

    const signupRes = await agent.post("/api/v1/auth/signup").send({
      name: "Alice Johnson",
      email,
      password,
      title: "Product Engineer",
    });

    expect(signupRes.status).toBe(201);
    expect(signupRes.body.success).toBe(true);
    expect(signupRes.body.data.user.email).toBe(email.toLowerCase());
    expect(signupRes.body.data.user.emailVerified).toBe(false);
    expect(signupRes.body.data.user).not.toHaveProperty("passwordHash");

    // Duplicate email signup -> 409 EMAIL_EXISTS
    const dupRes = await agent.post("/api/v1/auth/signup").send({
      name: "Alice Clone",
      email,
      password,
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe("EMAIL_EXISTS");

    // Unverified login blocked with 403 EMAIL_NOT_VERIFIED
    const unverifiedLogin = await agent.post("/api/v1/auth/login").send({
      email,
      password,
    });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.code).toBe("EMAIL_NOT_VERIFIED");

    // Extract 6-digit verification code from captured email
    const mail = findLatestEmailTo(email);
    const { code } = extractVerificationData(mail);

    // Wrong code fails with 400
    const badVerify = await agent.post("/api/v1/auth/verify-email").send({
      email,
      code: "000000" === code ? "111111" : "000000",
    });
    expect(badVerify.status).toBe(400);

    // Correct code verifies and sets auth + CSRF cookies
    const verifyRes = await agent.post("/api/v1/auth/verify-email").send({
      email,
      code,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.emailVerified).toBe(true);
    expect(typeof verifyRes.body.data.csrfToken).toBe("string");

    const setCookies = verifyRes.headers["set-cookie"];
    expect(extractCookieFromSetCookie(setCookies, COOKIE_NAMES.ACCESS_TOKEN)).toBeTruthy();
    expect(extractCookieFromSetCookie(setCookies, COOKIE_NAMES.REFRESH_TOKEN)).toBeTruthy();
    expect(extractCookieFromSetCookie(setCookies, COOKIE_NAMES.CSRF_TOKEN)).toBeTruthy();

    // /auth/me works with verified session
    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(email.toLowerCase());
    expect(meRes.body.data.pendingInvitationCount).toBe(0);
  });

  it("verifies email via token link and supports resend verification without enumeration", async () => {
    const agent = createAgent();
    const email = nextEmail("auth-token");

    await agent
      .post("/api/v1/auth/signup")
      .send({ name: "Bob Token", email, password: "Password123!" })
      .expect(201);

    const initialOutboxCount = getTestEmailOutbox().length;

    // Resend for non-existent email returns 200 without sending email (no enumeration)
    const unknownResend = await agent
      .post("/api/v1/auth/resend-verification")
      .send({ email: nextEmail("nobody") });
    expect(unknownResend.status).toBe(200);
    expect(getTestEmailOutbox()).toHaveLength(initialOutboxCount);

    // Resend for existing unverified email sends a new verification email
    const validResend = await agent
      .post("/api/v1/auth/resend-verification")
      .send({ email });
    expect(validResend.status).toBe(200);
    expect(getTestEmailOutbox()).toHaveLength(initialOutboxCount + 1);

    const latestMail = findLatestEmailTo(email);
    const { token } = extractVerificationData(latestMail);

    // Verify using token link
    const verifyRes = await agent
      .post("/api/v1/auth/verify-email")
      .send({ token });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.emailVerified).toBe(true);

    // Resend for already verified email returns 200 without sending another email
    const afterVerifyCount = getTestEmailOutbox().length;
    await agent
      .post("/api/v1/auth/resend-verification")
      .send({ email })
      .expect(200);
    expect(getTestEmailOutbox()).toHaveLength(afterVerifyCount);
  });

  it("supports login, refresh token rotation, logout, and logout-all", async () => {
    const email = nextEmail("auth-session");
    const password = "Password123!";

    const setupAgent = createAgent();
    await setupAgent
      .post("/api/v1/auth/signup")
      .send({ name: "Session User", email, password })
      .expect(201);
    const { code } = extractVerificationData(findLatestEmailTo(email));
    await setupAgent
      .post("/api/v1/auth/verify-email")
      .send({ email, code })
      .expect(200);

    // Wrong password -> 401
    const agent1 = createAgent();
    const badLogin = await agent1
      .post("/api/v1/auth/login")
      .send({ email, password: "WrongPassword1!" });
    expect(badLogin.status).toBe(401);

    // Valid login -> 200 + cookies + CSRF
    const loginRes = await agent1
      .post("/api/v1/auth/login")
      .send({ email, password });
    expect(loginRes.status).toBe(200);
    expect(typeof loginRes.body.data.csrfToken).toBe("string");
    const initialRefresh = extractCookieFromSetCookie(
      loginRes.headers["set-cookie"],
      COOKIE_NAMES.REFRESH_TOKEN
    );
    expect(initialRefresh).toBeTruthy();

    // Refresh rotates refresh token & issues new CSRF token
    const refreshRes = await agent1.post("/api/v1/auth/refresh");
    expect(refreshRes.status).toBe(200);
    expect(typeof refreshRes.body.data.csrfToken).toBe("string");
    const rotatedRefresh = extractCookieFromSetCookie(
      refreshRes.headers["set-cookie"],
      COOKIE_NAMES.REFRESH_TOKEN
    );
    expect(rotatedRefresh).toBeTruthy();
    expect(rotatedRefresh).not.toBe(initialRefresh);

    // Logout revokes session & clears cookies
    const logoutRes = await agent1.post("/api/v1/auth/logout");
    expect(logoutRes.status).toBe(200);
    await agent1.get("/api/v1/auth/me").expect(401);

    // Log in two separate agents, then logout-all from agent2 revokes agent3's refresh token too
    const agent2 = createAgent();
    const agent3 = createAgent();
    await agent2.post("/api/v1/auth/login").send({ email, password }).expect(200);
    await agent3.post("/api/v1/auth/login").send({ email, password }).expect(200);

    const logoutAllRes = await agent2.post("/api/v1/auth/logout-all");
    expect(logoutAllRes.status).toBe(200);

    await agent2.get("/api/v1/auth/me").expect(401);
    const agent3Refresh = await agent3.post("/api/v1/auth/refresh");
    expect(agent3Refresh.status).toBe(401);
  });

  it("handles forgot-password, reset-password without enumeration, and change-password", async () => {
    const email = nextEmail("auth-pw");
    const initialPassword = "Password123!";
    const resetPassword = "ResetPassword456!";
    const finalPassword = "FinalPassword789!";

    const agent = createAgent();
    await agent
      .post("/api/v1/auth/signup")
      .send({ name: "Reset User", email, password: initialPassword })
      .expect(201);
    const { code } = extractVerificationData(findLatestEmailTo(email));
    await agent
      .post("/api/v1/auth/verify-email")
      .send({ email, code })
      .expect(200);

    const outboxBefore = getTestEmailOutbox().length;
    // Unknown email still returns 200 without sending email
    await agent
      .post("/api/v1/auth/forgot-password")
      .send({ email: nextEmail("missing") })
      .expect(200);
    expect(getTestEmailOutbox()).toHaveLength(outboxBefore);

    // Known email sends reset email
    await agent.post("/api/v1/auth/forgot-password").send({ email }).expect(200);
    expect(getTestEmailOutbox()).toHaveLength(outboxBefore + 1);

    const resetToken = extractResetToken(findLatestEmailTo(email));

    // Reset password succeeds and invalidates token after single use
    await agent
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, password: resetPassword })
      .expect(200);

    await agent
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, password: "AnotherPassword123!" })
      .expect(400);

    // Old password rejected, new password accepted
    const freshAgent = createAgent();
    await freshAgent
      .post("/api/v1/auth/login")
      .send({ email, password: initialPassword })
      .expect(401);

    await freshAgent
      .post("/api/v1/auth/login")
      .send({ email, password: resetPassword })
      .expect(200);

    // Another session exists before change-password
    const otherAgent = createAgent();
    await otherAgent
      .post("/api/v1/auth/login")
      .send({ email, password: resetPassword })
      .expect(200);

    // Wrong currentPassword fails
    await freshAgent
      .post("/api/v1/auth/change-password")
      .send({ currentPassword: "WrongCurrent1!", newPassword: finalPassword })
      .expect(400);

    // Valid change-password succeeds & revokes other sessions
    await freshAgent
      .post("/api/v1/auth/change-password")
      .send({ currentPassword: resetPassword, newPassword: finalPassword })
      .expect(200);

    // Other session's refresh token is revoked
    await otherAgent.post("/api/v1/auth/refresh").expect(401);

    // Current session can refresh, and new login works with finalPassword
    await freshAgent.post("/api/v1/auth/refresh").expect(200);

    const verifyLogin = createAgent();
    await verifyLogin
      .post("/api/v1/auth/login")
      .send({ email, password: finalPassword })
      .expect(200);
  });

  it("blocks suspended user accounts on login and authenticated routes", async () => {
    const email = nextEmail("suspended");
    const password = "Password123!";
    const agent = createAgent();

    await agent
      .post("/api/v1/auth/signup")
      .send({ name: "Suspended User", email, password })
      .expect(201);
    const { code } = extractVerificationData(findLatestEmailTo(email));
    await agent
      .post("/api/v1/auth/verify-email")
      .send({ email, code })
      .expect(200);

    await UserModel.updateOne({ email }, { $set: { status: "SUSPENDED" } });

    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(403);
    expect(meRes.body.code).toBe("ACCOUNT_SUSPENDED");

    const loginRes = await createAgent()
      .post("/api/v1/auth/login")
      .send({ email, password });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.code).toBe("ACCOUNT_SUSPENDED");
  });
});
