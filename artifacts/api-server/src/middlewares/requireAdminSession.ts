import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";

export interface AdminSessionRequest extends Request {
  adminEmail: string;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const ADMIN_SESSION_COOKIE = "admin_session";

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET must be set to use the admin login");
  }
  return secret;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

/**
 * Builds a signed admin session token: `<base64url(email)>.<expiresAtMs>.<hmac>`.
 * The email is base64url-encoded before joining with `.` because real email
 * addresses routinely contain dots (e.g. "first.last@company.com"), which
 * would otherwise break naive `split(".")` parsing on verification.
 * This is completely independent from Clerk — the founder-only admin login
 * never touches the `users` table or Clerk sessions.
 */
export function createAdminSessionToken(email: string): string {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const encodedEmail = Buffer.from(email, "utf8").toString("base64url");
  const payload = `${encodedEmail}.${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminSessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [encodedEmail, expiresAtStr, sig] = parts;
  const payload = `${encodedEmail}.${expiresAtStr}`;
  const expected = sign(payload);
  if (expected.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) {
    return null;
  }
  const expiresAt = parseInt(expiresAtStr, 10);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return null;

  let email: string;
  try {
    email = Buffer.from(encodedEmail, "base64url").toString("utf8");
  } catch {
    return null;
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || email !== adminEmail) return null;
  return email;
}

// NOTE on cookie scoping: the marketplace frontend and this API are served
// under the same public origin (path-based routing puts the API at
// `/api/...` on the same domain as the web app), so the admin session
// cookie only ever needs to travel same-site. SameSite=Lax (set where the
// cookie is issued) means it is never attached to cross-site requests,
// which closes off CSRF from other origins even though the global CORS
// policy is permissive for the bearer-token-based Clerk endpoints.
export const requireAdminSession = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const token = req.cookies?.[ADMIN_SESSION_COOKIE] as string | undefined;
  const email = verifyAdminSessionToken(token);
  if (!email) {
    res.status(401).json({ error: "Admin session required" });
    return;
  }
  (req as AdminSessionRequest).adminEmail = email;
  next();
};
