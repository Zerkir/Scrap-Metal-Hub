import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, sellerProfilesTable } from "@workspace/db";
import {
  UpdateMeBody,
  GetMeResponse,
  UpdateMeResponse,
  GetMySellerProfileResponse,
} from "@workspace/api-zod";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.get("/me", requireAuth, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, authReq.userId));
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(GetMeResponse.parse({ ...user, createdAt: user.createdAt.toISOString() }));
});

router.patch("/me", requireAuth, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const parsed = UpdateMeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.role !== undefined) {
    // Users can only self-assign buyer or seller — never admin.
    // Admin role is reserved and can only be assigned out-of-band (e.g. direct DB).
    if (parsed.data.role === "admin") {
      res.status(403).json({ error: "Cannot self-assign admin role" });
      return;
    }

    // Role is a one-time choice made during onboarding. Once set, a user is
    // permanently locked to that terminal (buyer or seller) — only an admin
    // can change it afterwards, via /admin/users/:id/role.
    if (authReq.userRole !== null) {
      res.status(403).json({
        error: "Role is already set and cannot be changed. Contact an admin to switch terminals.",
      });
      return;
    }

    updateData.role = parsed.data.role;
    // If becoming a seller, provision a seller profile if not already present
    if (parsed.data.role === "seller") {
      const existing = await db
        .select()
        .from(sellerProfilesTable)
        .where(eq(sellerProfilesTable.userId, authReq.userId));
      if (existing.length === 0) {
        await db.insert(sellerProfilesTable).values({ userId: authReq.userId });
      }
    }
  }

  const [updated] = await db
    .update(usersTable)
    .set(updateData)
    .where(eq(usersTable.id, authReq.userId))
    .returning();

  res.json(UpdateMeResponse.parse({ ...updated, createdAt: updated.createdAt.toISOString() }));
});

router.get("/me/seller-profile", requireAuth, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const [profile] = await db
    .select()
    .from(sellerProfilesTable)
    .where(eq(sellerProfilesTable.userId, authReq.userId));
  if (!profile) {
    res.status(404).json({ error: "No seller profile found" });
    return;
  }
  res.json(GetMySellerProfileResponse.parse(profile));
});

export default router;
