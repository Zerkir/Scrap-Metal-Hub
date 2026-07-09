import crypto from "node:crypto";
import { Router, type IRouter } from "express";
import { eq, and, gt, desc } from "drizzle-orm";
import { db, adminOtpCodesTable } from "@workspace/db";
import {
  AdminAuthRequestOtpBody,
  AdminAuthVerifyOtpBody,
  AdminAuthRequestOtpResponse,
  AdminAuthVerifyOtpResponse,
  AdminAuthMeResponse,
} from "@workspace/api-zod";
import { logger } from "../lib/logger";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  requireAdminSession,
  type AdminSessionRequest,
} from "../middlewares/requireAdminSession";

const router: IRouter = Router();

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 1 minute between requests
const MAX_VERIFY_ATTEMPTS = 5; // lock out a code after this many wrong guesses

function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function timingSafeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function sendOtpEmail(email: string, code: string): Promise<void> {
  const { ReplitConnectors } = await import("@replit/connectors-sdk");
  const connectors = new ReplitConnectors();
  const res = await connectors.proxy("resend", "/emails", {
    method: "POST",
    body: {
      from: "MetalX Admin <onboarding@resend.dev>",
      to: [email],
      subject: `Your MetalX admin login code: ${code}`,
      html: `<p>Your one-time admin login code is:</p><h2 style="font-family:monospace;letter-spacing:4px;">${code}</h2><p>This code expires in 10 minutes. If you did not request this, ignore this email.</p>`,
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    logger.error({ status: res.status, body: text }, "Failed to send admin OTP email");
    throw new Error("Failed to send OTP email");
  }
}

// POST /admin-auth/request-otp — always returns { sent: true } regardless of whether
// the email matches, so probing this endpoint cannot reveal the admin's address.
router.post("/admin-auth/request-otp", async (req, res): Promise<void> => {
  const parsed = AdminAuthRequestOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const email = normalizeEmail(parsed.data.email);
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  // Respond identically and immediately for every input — no DB lookups or
  // outbound email sends are awaited on the request path. Awaiting that work
  // only for a matching email would create a timing oracle that lets an
  // attacker probe for the founder's address by measuring response latency.
  res.json(AdminAuthRequestOtpResponse.parse({ sent: true }));

  if (adminEmail && email === adminEmail) {
    void issueOtpIfCooledDown(email).catch((err) => {
      logger.error({ err }, "admin OTP issuance failed");
    });
  }
});

async function issueOtpIfCooledDown(email: string): Promise<void> {
  const [recent] = await db
    .select()
    .from(adminOtpCodesTable)
    .where(eq(adminOtpCodesTable.email, email))
    .orderBy(desc(adminOtpCodesTable.createdAt))
    .limit(1);

  const cooledDown = !recent || Date.now() - recent.createdAt.getTime() > RESEND_COOLDOWN_MS;
  if (!cooledDown) return;

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await db.insert(adminOtpCodesTable).values({
    email,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  await sendOtpEmail(email, code);
}

router.post("/admin-auth/verify-otp", async (req, res): Promise<void> => {
  const parsed = AdminAuthVerifyOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const email = normalizeEmail(parsed.data.email);
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || email !== adminEmail) {
    res.status(401).json({ error: "Invalid or expired code" });
    return;
  }

  const [candidate] = await db
    .select()
    .from(adminOtpCodesTable)
    .where(
      and(
        eq(adminOtpCodesTable.email, email),
        eq(adminOtpCodesTable.consumed, false),
        gt(adminOtpCodesTable.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(adminOtpCodesTable.createdAt))
    .limit(1);

  // Lock a code out after too many wrong guesses, bounding brute force
  // against the 6-digit space within the 10-minute validity window.
  if (candidate && candidate.failedAttempts >= MAX_VERIFY_ATTEMPTS) {
    res.status(401).json({ error: "Invalid or expired code" });
    return;
  }

  if (!candidate || !timingSafeHashEqual(candidate.codeHash, hashCode(parsed.data.code))) {
    if (candidate) {
      await db
        .update(adminOtpCodesTable)
        .set({ failedAttempts: candidate.failedAttempts + 1 })
        .where(eq(adminOtpCodesTable.id, candidate.id));
    }
    res.status(401).json({ error: "Invalid or expired code" });
    return;
  }

  await db
    .update(adminOtpCodesTable)
    .set({ consumed: true })
    .where(eq(adminOtpCodesTable.id, candidate.id));

  const token = createAdminSessionToken(email);
  res.cookie(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    // The marketplace frontend and this API share the same public origin
    // (path-based routing), so the cookie only ever needs to travel
    // same-site — Lax also means it's never attached to cross-site
    // requests, closing off CSRF from other origins.
    sameSite: "lax",
    maxAge: 12 * 60 * 60 * 1000,
  });
  res.json(AdminAuthVerifyOtpResponse.parse({ email }));
});

router.post("/admin-auth/logout", async (_req, res): Promise<void> => {
  res.clearCookie(ADMIN_SESSION_COOKIE);
  res.json({ ok: true });
});

router.get("/admin-auth/me", requireAdminSession, async (req, res): Promise<void> => {
  const authReq = req as AdminSessionRequest;
  res.json(AdminAuthMeResponse.parse({ email: authReq.adminEmail }));
});

export default router;
