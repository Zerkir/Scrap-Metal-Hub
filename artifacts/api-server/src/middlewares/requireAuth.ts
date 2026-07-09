import { getAuth, clerkClient } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface AuthenticatedRequest extends Request {
  userId: number;
  clerkId: string;
  userRole: string | null;
}

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const auth = getAuth(req);
  const clerkId = auth?.userId;
  if (!clerkId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  // JIT-provision user record
  let [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkId, clerkId));

  if (!user) {
    // Session-token claims don't reliably include name/email unless custom
    // claims are configured, so fetch the real profile from Clerk's backend
    // API on first sign-in rather than storing blank strings.
    let name = "";
    let email = "";
    try {
      const clerkUser = await clerkClient.users.getUser(clerkId);
      const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim();
      const primaryEmail = clerkUser.emailAddresses.find(
        (e) => e.id === clerkUser.primaryEmailAddressId,
      )?.emailAddress ?? clerkUser.emailAddresses[0]?.emailAddress ?? "";
      name = fullName || (primaryEmail ? primaryEmail.split("@")[0] : "");
      email = primaryEmail;
    } catch {
      // Fall back to session claims if the Clerk API lookup fails for any reason.
      name = (auth.sessionClaims as Record<string, unknown>)?.name as string ?? "";
      email = ((auth.sessionClaims as Record<string, unknown>)?.email as string) ?? "";
    }
    const [created] = await db
      .insert(usersTable)
      .values({ clerkId, name, email })
      .returning();
    user = created;
  } else if (!user.name && !user.email) {
    // Backfill accounts created before the profile lookup above existed —
    // they were JIT-provisioned with blank name/email.
    try {
      const clerkUser = await clerkClient.users.getUser(clerkId);
      const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim();
      const primaryEmail = clerkUser.emailAddresses.find(
        (e) => e.id === clerkUser.primaryEmailAddressId,
      )?.emailAddress ?? clerkUser.emailAddresses[0]?.emailAddress ?? "";
      const name = fullName || (primaryEmail ? primaryEmail.split("@")[0] : "");
      if (name || primaryEmail) {
        const [updated] = await db
          .update(usersTable)
          .set({ name, email: primaryEmail })
          .where(eq(usersTable.id, user.id))
          .returning();
        user = updated;
      }
    } catch {
      // Non-fatal — leave the existing (blank) record as-is if the lookup fails.
    }
  }

  (req as AuthenticatedRequest).userId = user.id;
  (req as AuthenticatedRequest).clerkId = clerkId;
  (req as AuthenticatedRequest).userRole = user.role;
  next();
};

export const requireRole = (role: "buyer" | "seller" | "admin") =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.userRole !== role) {
      res.status(403).json({ error: `Requires ${role} role` });
      return;
    }
    next();
  };

export const requireAdmin = requireRole("admin");
export const requireSeller = requireRole("seller");
export const requireBuyer = requireRole("buyer");

/**
 * Allows any authenticated user who is NOT an admin to perform trading actions
 * (both buyer-side and seller-side). Replaces the old requireBuyer / requireSeller
 * guards on routes that dual-role users need to access from either terminal.
 */
export const requireTrader = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  if (authReq.userRole === "admin") {
    res.status(403).json({ error: "Admin users cannot perform trading actions" });
    return;
  }
  next();
};
