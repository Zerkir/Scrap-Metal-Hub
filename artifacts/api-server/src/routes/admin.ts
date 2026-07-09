import { Router, type IRouter } from "express";
import { eq, desc, inArray } from "drizzle-orm";
import {
  db,
  usersTable,
  sellerProfilesTable,
  listingsTable,
  allocationsTable,
  demandsTable,
} from "@workspace/db";
import {
  AdminToggleBlacklistParams,
  AdminToggleBlacklistBody,
  AdminToggleBlacklistResponse,
  AdminListSellersResponse,
  AdminListDisputesResponse,
  AdminResolveDisputeParams,
  AdminResolveDisputeBody,
  AdminResolveDisputeResponse,
  AdminGetSummaryResponse,
  AdminGetMarketOverviewResponse,
  AdminChangeUserRoleParams,
  AdminChangeUserRoleBody,
  AdminChangeUserRoleResponse,
} from "@workspace/api-zod";
import { requireAdminSession } from "../middlewares/requireAdminSession";
import { checkAndFailExpiredAllocations } from "../lib/deadlineCheck";

const router: IRouter = Router();

// All admin routes are gated by the hidden founder-only admin session
// (email OTP login, see routes/admin-auth.ts) — never by Clerk.
router.use("/admin", requireAdminSession);

function mapAlloc(a: typeof allocationsTable.$inferSelect) {
  return {
    id: a.id,
    demandId: a.demandId,
    listingId: a.listingId,
    quantity: parseFloat(a.quantity),
    pricePerTon: parseFloat(a.pricePerTon),
    escrowAmount: parseFloat(a.escrowAmount),
    sellerPayout: a.sellerPayout ? parseFloat(a.sellerPayout) : null,
    deliveryDeadline: a.deliveryDeadline instanceof Date ? a.deliveryDeadline.toISOString() : a.deliveryDeadline,
    status: a.status,
    disputeReason: a.disputeReason ?? null,
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : a.createdAt,
  };
}

async function mapAllocDetail(a: typeof allocationsTable.$inferSelect) {
  const [listing] = await db.select().from(listingsTable).where(eq(listingsTable.id, a.listingId));
  const [demand] = await db.select().from(demandsTable).where(eq(demandsTable.id, a.demandId));
  const [buyer] = await db.select().from(usersTable).where(eq(usersTable.id, demand?.buyerId ?? 0));
  const [seller] = await db.select().from(usersTable).where(eq(usersTable.id, listing?.sellerId ?? 0));
  return {
    ...mapAlloc(a),
    listing: listing
      ? {
          id: listing.id,
          sellerId: listing.sellerId,
          sellerName: seller?.name ?? "",
          material: listing.material,
          grade: listing.grade,
          quantityTons: parseFloat(listing.quantityTons),
          remainingQuantityTons: parseFloat(listing.remainingQuantityTons),
          askPricePerTon: parseFloat(listing.askPricePerTon),
          availableUntil: listing.availableUntil instanceof Date ? listing.availableUntil.toISOString() : listing.availableUntil,
          status: listing.status,
          createdAt: listing.createdAt instanceof Date ? listing.createdAt.toISOString() : listing.createdAt,
        }
      : null,
    demand: demand
      ? {
          id: demand.id,
          buyerId: demand.buyerId,
          material: demand.material,
          grade: demand.grade,
          quantityNeededTons: parseFloat(demand.quantityNeededTons),
          remainingQuantityTons: parseFloat(demand.remainingQuantityTons),
          minPricePerTon: parseFloat(demand.minPricePerTon),
          maxPricePerTon: parseFloat(demand.maxPricePerTon),
          status: demand.status,
          createdAt: demand.createdAt instanceof Date ? demand.createdAt.toISOString() : demand.createdAt,
        }
      : null,
    buyerName: buyer?.name ?? "",
    sellerName: seller?.name ?? "",
  };
}

router.get("/admin/sellers", async (req, res): Promise<void> => {
  const profiles = await db
    .select()
    .from(sellerProfilesTable)
    .orderBy(desc(sellerProfilesTable.missedDeliveryCount));

  const result = await Promise.all(
    profiles.map(async (p) => {
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, p.userId));
      const listings = await db.select().from(listingsTable).where(eq(listingsTable.sellerId, p.userId));
      return {
        id: p.id,
        userId: p.userId,
        name: user?.name ?? "",
        email: user?.email ?? "",
        missedDeliveryCount: p.missedDeliveryCount,
        blacklisted: p.blacklisted,
        totalListings: listings.length,
        openListings: listings.filter((l) => l.status === "open").length,
        createdAt: user?.createdAt instanceof Date ? user.createdAt.toISOString() : String(user?.createdAt ?? ""),
      };
    }),
  );

  res.json(AdminListSellersResponse.parse(result));
});

router.patch("/admin/sellers/:id/blacklist", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = AdminToggleBlacklistParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = AdminToggleBlacklistBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [profile] = await db
    .update(sellerProfilesTable)
    .set({ blacklisted: parsed.data.blacklisted })
    .where(eq(sellerProfilesTable.id, params.data.id))
    .returning();
  if (!profile) { res.status(404).json({ error: "Seller profile not found" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, profile.userId));
  const listings = await db.select().from(listingsTable).where(eq(listingsTable.sellerId, profile.userId));

  res.json(
    AdminToggleBlacklistResponse.parse({
      id: profile.id,
      userId: profile.userId,
      name: user?.name ?? "",
      email: user?.email ?? "",
      missedDeliveryCount: profile.missedDeliveryCount,
      blacklisted: profile.blacklisted,
      totalListings: listings.length,
      openListings: listings.filter((l) => l.status === "open").length,
      createdAt: user?.createdAt instanceof Date ? user.createdAt.toISOString() : String(user?.createdAt ?? ""),
    }),
  );
});

// Admin-only: change a user's buyer/seller role. This is the ONLY way to
// move a user between terminals after onboarding — users can never
// self-switch (see PATCH /me, which rejects role changes once set).
router.patch("/admin/users/:id/role", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = AdminChangeUserRoleParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = AdminChangeUserRoleBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [existing] = await db.select().from(usersTable).where(eq(usersTable.id, params.data.id));
  if (!existing) { res.status(404).json({ error: "User not found" }); return; }
  if (existing.role === "admin") {
    res.status(403).json({ error: "Cannot change an admin's role" });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ role: parsed.data.role })
    .where(eq(usersTable.id, params.data.id))
    .returning();

  // Provision a seller profile if the user is now a seller and doesn't have one.
  if (parsed.data.role === "seller") {
    const [profile] = await db
      .select()
      .from(sellerProfilesTable)
      .where(eq(sellerProfilesTable.userId, updated.id));
    if (!profile) {
      await db.insert(sellerProfilesTable).values({ userId: updated.id });
    }
  }

  res.json(
    AdminChangeUserRoleResponse.parse({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      createdAt: updated.createdAt instanceof Date ? updated.createdAt.toISOString() : updated.createdAt,
    }),
  );
});

router.get("/admin/disputes", async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const disputed = await db.select().from(allocationsTable).where(eq(allocationsTable.status, "disputed"));
  const detailed = await Promise.all(disputed.map(mapAllocDetail));
  res.json(AdminListDisputesResponse.parse(detailed));
});

router.post("/admin/allocations/:id/resolve", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = AdminResolveDisputeParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = AdminResolveDisputeBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [alloc] = await db.select().from(allocationsTable).where(eq(allocationsTable.id, params.data.id));
  if (!alloc) { res.status(404).json({ error: "Allocation not found" }); return; }
  if (alloc.status !== "disputed") { res.status(400).json({ error: "Allocation is not disputed" }); return; }

  let newStatus: "resolved" | "refunded";
  if (parsed.data.action === "release_to_seller") {
    newStatus = "resolved";
  } else {
    newStatus = "refunded";
    // Increment seller's missedDeliveryCount
    const [listing] = await db.select().from(listingsTable).where(eq(listingsTable.id, alloc.listingId));
    if (listing) {
      const [profile] = await db.select().from(sellerProfilesTable).where(eq(sellerProfilesTable.userId, listing.sellerId));
      if (profile) {
        await db
          .update(sellerProfilesTable)
          .set({ missedDeliveryCount: profile.missedDeliveryCount + 1 })
          .where(eq(sellerProfilesTable.id, profile.id));
      }
    }
  }

  const [updated] = await db
    .update(allocationsTable)
    .set({ status: newStatus })
    .where(eq(allocationsTable.id, alloc.id))
    .returning();

  res.json(AdminResolveDisputeResponse.parse(mapAlloc(updated)));
});

router.get("/admin/summary", async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();

  const sellers = await db.select().from(sellerProfilesTable);
  const buyers = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.role, "buyer"));
  const listings = await db.select().from(listingsTable);
  const demands = await db.select().from(demandsTable);
  const allocs = await db.select().from(allocationsTable);

  const totalEscrowed = allocs
    .filter((a) => a.status === "escrowed")
    .reduce((s, a) => s + parseFloat(a.escrowAmount), 0);
  const totalCompletedValue = allocs
    .filter((a) => a.status === "completed" && a.sellerPayout)
    .reduce((s, a) => s + parseFloat(a.sellerPayout!), 0);

  res.json(
    AdminGetSummaryResponse.parse({
      totalSellers: sellers.length,
      blacklistedSellers: sellers.filter((s) => s.blacklisted).length,
      totalBuyers: buyers.length,
      openListings: listings.filter((l) => l.status === "open").length,
      openDemands: demands.filter((d) => d.status === "open").length,
      activeAllocations: allocs.filter((a) => ["reserved", "escrowed", "shipped"].includes(a.status)).length,
      pendingDisputes: allocs.filter((a) => a.status === "disputed").length,
      totalEscrowed,
      totalCompletedValue,
    }),
  );
});

// GET /admin/market-overview?mode=buyer|seller|god
// Lets the founder preview the live marketplace the way a buyer or seller
// would see it (counterparty identity redacted), or see everything
// de-anonymized in "god" mode.
router.get("/admin/market-overview", async (req, res): Promise<void> => {
  const modeRaw = typeof req.query.mode === "string" ? req.query.mode : "god";
  const mode = (["buyer", "seller", "god"].includes(modeRaw) ? modeRaw : "god") as
    | "buyer"
    | "seller"
    | "god";

  const listings = await db
    .select()
    .from(listingsTable)
    .orderBy(desc(listingsTable.createdAt));
  const demands = await db
    .select()
    .from(demandsTable)
    .orderBy(desc(demandsTable.createdAt));

  const sellerIds = [...new Set(listings.map((l) => l.sellerId))];
  const buyerIds = [...new Set(demands.map((d) => d.buyerId))];
  const sellers = sellerIds.length
    ? await db.select().from(usersTable).where(inArray(usersTable.id, sellerIds))
    : [];
  const buyers = buyerIds.length
    ? await db.select().from(usersTable).where(inArray(usersTable.id, buyerIds))
    : [];
  const sellerNameById = new Map(sellers.map((s) => [s.id, s.name]));
  const buyerNameById = new Map(buyers.map((b) => [b.id, b.name]));

  // God mode shows real names for both sides. Buyer mode is what a buyer
  // sees when browsing listings (seller identity redacted). Seller mode is
  // what a seller sees when browsing demands (buyer identity redacted).
  res.json(
    AdminGetMarketOverviewResponse.parse({
      mode,
      listings: listings.map((l) => ({
        id: l.id,
        sellerName: mode === "god" || mode === "seller" ? sellerNameById.get(l.sellerId) ?? "" : null,
        material: l.material,
        grade: l.grade,
        remainingQuantityTons: parseFloat(l.remainingQuantityTons),
        askPricePerTon: parseFloat(l.askPricePerTon),
        status: l.status,
        createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt,
      })),
      demands: demands.map((d) => ({
        id: d.id,
        buyerName: mode === "god" || mode === "buyer" ? buyerNameById.get(d.buyerId) ?? "" : null,
        material: d.material,
        grade: d.grade,
        remainingQuantityTons: parseFloat(d.remainingQuantityTons),
        minPricePerTon: parseFloat(d.minPricePerTon),
        maxPricePerTon: parseFloat(d.maxPricePerTon),
        status: d.status,
        createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : d.createdAt,
      })),
    }),
  );
});

export default router;
