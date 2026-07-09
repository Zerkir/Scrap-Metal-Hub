import { Router, type IRouter } from "express";
import { eq, and, lte, ne, inArray } from "drizzle-orm";
import {
  db,
  demandsTable,
  listingsTable,
  usersTable,
  sellerProfilesTable,
  allocationsTable,
} from "@workspace/db";
import {
  CreateDemandBody,
  CreateDemandResponse,
  GetMyDemandParams,
  GetMyDemandResponse,
  GetMyDemandsResponse,
  DeleteDemandParams,
  DeleteDemandBody,
  DeleteDemandResponse,
  GetDemandMatchesParams,
  GetDemandMatchesResponse,
  CheckDemandLiveAllocationsParams,
  CheckDemandLiveAllocationsResponse,
  GetMyBuyerSummaryResponse,
} from "@workspace/api-zod";
import { requireAuth, requireTrader, type AuthenticatedRequest } from "../middlewares/requireAuth";
import { checkAndFailExpiredAllocations } from "../lib/deadlineCheck";
import { notifyUser } from "../lib/notify";

const router: IRouter = Router();

const LIVE_STATUSES = ["reserved", "escrowed", "shipped"] as const;

function mapDemand(d: typeof demandsTable.$inferSelect) {
  return {
    id: d.id,
    buyerId: d.buyerId,
    material: d.material,
    grade: d.grade,
    quantityNeededTons: parseFloat(d.quantityNeededTons),
    remainingQuantityTons: parseFloat(d.remainingQuantityTons),
    minPricePerTon: parseFloat(d.minPricePerTon),
    maxPricePerTon: parseFloat(d.maxPricePerTon),
    status: d.status,
    createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : d.createdAt,
  };
}

router.get("/my/demands", requireAuth, requireTrader, async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const authReq = req as AuthenticatedRequest;
  const demands = await db
    .select()
    .from(demandsTable)
    .where(and(eq(demandsTable.buyerId, authReq.userId), ne(demandsTable.status, "deleted")));
  res.json(GetMyDemandsResponse.parse(demands.map(mapDemand)));
});

router.post("/my/demands", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const parsed = CreateDemandBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const d = parsed.data;
  const [demand] = await db
    .insert(demandsTable)
    .values({
      buyerId: authReq.userId,
      material: d.material,
      grade: d.grade,
      quantityNeededTons: d.quantityNeededTons.toString(),
      remainingQuantityTons: d.quantityNeededTons.toString(),
      minPricePerTon: d.minPricePerTon.toString(),
      maxPricePerTon: d.maxPricePerTon.toString(),
    })
    .returning();

  // Reverse-RFQ broadcast: push a match notification to every open seller
  // listing that already satisfies this demand, instead of waiting for the
  // seller to happen to check the "Market Book" later.
  const matchingListings = await db
    .select()
    .from(listingsTable)
    .where(
      and(
        eq(listingsTable.status, "open"),
        eq(listingsTable.material, demand.material),
        eq(listingsTable.grade, demand.grade),
        lte(listingsTable.askPricePerTon, demand.maxPricePerTon),
      ),
    );

  const blacklistedProfiles = await db
    .select()
    .from(sellerProfilesTable)
    .where(eq(sellerProfilesTable.blacklisted, true));
  const blacklistedIds = new Set(blacklistedProfiles.map((p) => p.userId));

  for (const listing of matchingListings) {
    if (blacklistedIds.has(listing.sellerId)) continue;
    if (parseFloat(listing.remainingQuantityTons) <= 0) continue;
    await notifyUser({
      userId: listing.sellerId,
      type: "demand_match",
      title: `New buyer demand matches your listing (${demand.material}, ${demand.grade})`,
      message: `A buyer wants ${d.quantityNeededTons}t of ${demand.material} (${demand.grade}) at up to ₹${d.maxPricePerTon}/ton — your listing #${listing.id} qualifies.`,
      meta: { demandId: demand.id, listingId: listing.id },
    });
  }

  res.status(201).json(CreateDemandResponse.parse(mapDemand(demand)));
});

router.get("/my/demands/:id", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetMyDemandParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [demand] = await db
    .select()
    .from(demandsTable)
    .where(and(eq(demandsTable.id, params.data.id), eq(demandsTable.buyerId, authReq.userId)));
  if (!demand) { res.status(404).json({ error: "Demand not found" }); return; }

  res.json(GetMyDemandResponse.parse(mapDemand(demand)));
});

router.delete("/my/demands/:id", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteDemandParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = DeleteDemandBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [demand] = await db
    .select()
    .from(demandsTable)
    .where(and(eq(demandsTable.id, params.data.id), eq(demandsTable.buyerId, authReq.userId)));
  if (!demand) { res.status(404).json({ error: "Demand not found" }); return; }

  // Find live allocations
  const liveAllocs = await db
    .select()
    .from(allocationsTable)
    .where(and(eq(allocationsTable.demandId, demand.id), inArray(allocationsTable.status, [...LIVE_STATUSES])));

  if (liveAllocs.length > 0 && !parsed.data.confirmCascade) {
    res.status(409).json({ error: "Demand has live allocations. Set confirmCascade=true to proceed." });
    return;
  }

  let cancelledAllocations = 0;
  let refundedAmount = 0;

  if (liveAllocs.length > 0 && parsed.data.confirmCascade) {
    for (const alloc of liveAllocs) {
      // Return quantity to listing
      const [listing] = await db.select().from(listingsTable).where(eq(listingsTable.id, alloc.listingId));
      if (listing) {
        const restored = parseFloat(listing.remainingQuantityTons) + parseFloat(alloc.quantity);
        await db.update(listingsTable).set({ remainingQuantityTons: restored.toFixed(3) }).where(eq(listingsTable.id, alloc.listingId));
      }
      const newStatus = alloc.status === "escrowed" || alloc.status === "shipped" ? "refunded" : "cancelled";
      if (alloc.status === "escrowed" || alloc.status === "shipped") {
        refundedAmount += parseFloat(alloc.escrowAmount);
      }
      await db.update(allocationsTable).set({ status: newStatus }).where(eq(allocationsTable.id, alloc.id));
      cancelledAllocations++;
    }
  }

  await db.update(demandsTable).set({ status: "deleted" }).where(eq(demandsTable.id, demand.id));

  res.json(DeleteDemandResponse.parse({ deleted: true, cancelledAllocations, refundedAmount }));
});

router.get("/my/demands/:id/check-live-allocations", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = CheckDemandLiveAllocationsParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [demand] = await db.select().from(demandsTable).where(and(eq(demandsTable.id, params.data.id), eq(demandsTable.buyerId, authReq.userId)));
  if (!demand) { res.status(404).json({ error: "Demand not found" }); return; }

  const liveAllocs = await db
    .select()
    .from(allocationsTable)
    .where(and(eq(allocationsTable.demandId, demand.id), inArray(allocationsTable.status, [...LIVE_STATUSES])));

  const estimatedRefundAmount = liveAllocs
    .filter((a) => a.status === "escrowed" || a.status === "shipped")
    .reduce((sum, a) => sum + parseFloat(a.escrowAmount), 0);

  res.json(
    CheckDemandLiveAllocationsResponse.parse({
      hasLiveAllocations: liveAllocs.length > 0,
      liveCount: liveAllocs.length,
      estimatedRefundAmount,
    }),
  );
});

router.get("/my/demands/:id/matches", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetDemandMatchesParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [demand] = await db.select().from(demandsTable).where(and(eq(demandsTable.id, params.data.id), eq(demandsTable.buyerId, authReq.userId)));
  if (!demand) { res.status(404).json({ error: "Demand not found" }); return; }

  // Get blacklisted seller user IDs
  const blacklistedProfiles = await db
    .select()
    .from(sellerProfilesTable)
    .where(eq(sellerProfilesTable.blacklisted, true));
  const blacklistedUserIds = blacklistedProfiles.map((p) => p.userId);

  // Match: same material, same grade, askPrice <= demand.maxPrice, open, non-blacklisted
  const allListings = await db
    .select()
    .from(listingsTable)
    .where(
      and(
        eq(listingsTable.status, "open"),
        eq(listingsTable.material, demand.material),
        eq(listingsTable.grade, demand.grade),
        lte(listingsTable.askPricePerTon, demand.maxPricePerTon),
      ),
    );

  const sellers = await db.select().from(usersTable);
  const sellerMap = Object.fromEntries(sellers.map((s) => [s.id, s.name]));

  const matches = allListings
    .filter((l) => !blacklistedUserIds.includes(l.sellerId))
    .filter((l) => parseFloat(l.remainingQuantityTons) > 0)
    .sort((a, b) => parseFloat(a.askPricePerTon) - parseFloat(b.askPricePerTon))
    .map((l, i) => ({
      id: l.id,
      sellerId: l.sellerId,
      sellerName: sellerMap[l.sellerId] ?? "Unknown",
      material: l.material,
      grade: l.grade,
      remainingQuantityTons: parseFloat(l.remainingQuantityTons),
      askPricePerTon: parseFloat(l.askPricePerTon),
      availableUntil: l.availableUntil instanceof Date ? l.availableUntil.toISOString() : l.availableUntil,
      status: l.status,
      matchScore: 1 / (i + 1), // price-rank score
    }));

  res.json(GetDemandMatchesResponse.parse(matches));
});

router.get("/my/buyer-summary", requireAuth, requireTrader, async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const authReq = req as AuthenticatedRequest;

  const demands = await db.select().from(demandsTable).where(eq(demandsTable.buyerId, authReq.userId));
  const demandIds = demands.map((d) => d.id);

  let activeAllocations = 0;
  let completedAllocations = 0;
  let totalEscrowed = 0;
  let totalSpent = 0;
  let pendingDisputeCount = 0;

  if (demandIds.length > 0) {
    const allocs = await db.select().from(allocationsTable).where(inArray(allocationsTable.demandId, demandIds));
    for (const a of allocs) {
      if (["reserved", "escrowed", "shipped"].includes(a.status)) activeAllocations++;
      if (a.status === "completed") { completedAllocations++; totalSpent += parseFloat(a.escrowAmount); }
      if (a.status === "escrowed") totalEscrowed += parseFloat(a.escrowAmount);
      if (a.status === "disputed") pendingDisputeCount++;
    }
  }

  res.json(
    GetMyBuyerSummaryResponse.parse({
      totalDemands: demands.filter((d) => d.status !== "deleted").length,
      openDemands: demands.filter((d) => d.status === "open").length,
      activeAllocations,
      completedAllocations,
      totalEscrowed,
      totalSpent,
      pendingDisputeCount,
    }),
  );
});

export default router;
