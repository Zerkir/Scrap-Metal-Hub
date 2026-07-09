import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, listingsTable, usersTable, sellerProfilesTable } from "@workspace/db";
import {
  CreateListingBody,
  CreateListingResponse,
  UpdateListingBody,
  UpdateListingParams,
  UpdateListingResponse,
  CloseListingParams,
  CloseListingResponse,
  GetMyListingParams,
  GetMyListingResponse,
  GetMyListingsResponse,
  GetMySellerSummaryResponse,
} from "@workspace/api-zod";
import { requireAuth, requireSeller, type AuthenticatedRequest } from "../middlewares/requireAuth";
import { checkAndFailExpiredAllocations } from "../lib/deadlineCheck";
import { allocationsTable } from "@workspace/db";
import { inArray, sql } from "drizzle-orm";

const router: IRouter = Router();

function mapListing(l: typeof listingsTable.$inferSelect, sellerName: string) {
  return {
    id: l.id,
    sellerId: l.sellerId,
    sellerName,
    material: l.material,
    grade: l.grade,
    quantityTons: parseFloat(l.quantityTons),
    remainingQuantityTons: parseFloat(l.remainingQuantityTons),
    askPricePerTon: parseFloat(l.askPricePerTon),
    availableUntil: l.availableUntil instanceof Date ? l.availableUntil.toISOString() : l.availableUntil,
    status: l.status,
    createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt,
  };
}

router.get("/my/listings", requireAuth, requireSeller, async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const authReq = req as AuthenticatedRequest;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, authReq.userId));
  const listings = await db
    .select()
    .from(listingsTable)
    .where(eq(listingsTable.sellerId, authReq.userId));
  res.json(GetMyListingsResponse.parse(listings.map((l) => mapListing(l, user?.name ?? ""))));
});

router.post("/my/listings", requireAuth, requireSeller, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const parsed = CreateListingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Auto-provision a seller profile on first listing creation so that any
  // authenticated user acting in seller mode gets tracked for missed deliveries.
  const [profile] = await db
    .select()
    .from(sellerProfilesTable)
    .where(eq(sellerProfilesTable.userId, authReq.userId));

  if (!profile) {
    await db.insert(sellerProfilesTable).values({ userId: authReq.userId });
  } else if (profile.blacklisted) {
    res.status(403).json({ error: "Blacklisted sellers cannot create new listings" });
    return;
  }

  const d = parsed.data;
  const [listing] = await db
    .insert(listingsTable)
    .values({
      sellerId: authReq.userId,
      material: d.material,
      grade: d.grade,
      quantityTons: d.quantityTons.toString(),
      remainingQuantityTons: d.quantityTons.toString(),
      askPricePerTon: d.askPricePerTon.toString(),
      availableUntil: new Date(d.availableUntil),
    })
    .returning();

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, authReq.userId));
  res.status(201).json(CreateListingResponse.parse(mapListing(listing, user?.name ?? "")));
});

router.get("/my/listings/:id", requireAuth, requireSeller, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetMyListingParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [listing] = await db
    .select()
    .from(listingsTable)
    .where(and(eq(listingsTable.id, params.data.id), eq(listingsTable.sellerId, authReq.userId)));
  if (!listing) { res.status(404).json({ error: "Listing not found" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, authReq.userId));
  res.json(GetMyListingResponse.parse(mapListing(listing, user?.name ?? "")));
});

router.patch("/my/listings/:id", requireAuth, requireSeller, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateListingParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = UpdateListingBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [existing] = await db
    .select()
    .from(listingsTable)
    .where(and(eq(listingsTable.id, params.data.id), eq(listingsTable.sellerId, authReq.userId)));
  if (!existing) { res.status(404).json({ error: "Listing not found" }); return; }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.material) updateData.material = parsed.data.material;
  if (parsed.data.grade) updateData.grade = parsed.data.grade;
  if (parsed.data.quantityTons) updateData.quantityTons = parsed.data.quantityTons.toString();
  if (parsed.data.askPricePerTon) updateData.askPricePerTon = parsed.data.askPricePerTon.toString();
  if (parsed.data.availableUntil) updateData.availableUntil = new Date(parsed.data.availableUntil);

  const [updated] = await db
    .update(listingsTable)
    .set(updateData)
    .where(eq(listingsTable.id, params.data.id))
    .returning();

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, authReq.userId));
  res.json(UpdateListingResponse.parse(mapListing(updated, user?.name ?? "")));
});

router.post("/my/listings/:id/close", requireAuth, requireSeller, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = CloseListingParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [existing] = await db
    .select()
    .from(listingsTable)
    .where(and(eq(listingsTable.id, params.data.id), eq(listingsTable.sellerId, authReq.userId)));
  if (!existing) { res.status(404).json({ error: "Listing not found" }); return; }

  const [updated] = await db
    .update(listingsTable)
    .set({ status: "closed" })
    .where(eq(listingsTable.id, params.data.id))
    .returning();

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, authReq.userId));
  res.json(CloseListingResponse.parse(mapListing(updated, user?.name ?? "")));
});

router.get("/my/seller-summary", requireAuth, requireSeller, async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const authReq = req as AuthenticatedRequest;

  const listings = await db.select().from(listingsTable).where(eq(listingsTable.sellerId, authReq.userId));
  const listingIds = listings.map((l) => l.id);

  const [profile] = await db.select().from(sellerProfilesTable).where(eq(sellerProfilesTable.userId, authReq.userId));

  let pendingShipments = 0;
  let totalRevenue = 0;
  let activeEscrowValue = 0;

  if (listingIds.length > 0) {
    const allocs = await db
      .select()
      .from(allocationsTable)
      .where(inArray(allocationsTable.listingId, listingIds));

    for (const a of allocs) {
      if (a.status === "escrowed") {
        pendingShipments++;
        activeEscrowValue += parseFloat(a.escrowAmount);
      }
      if (a.status === "completed" && a.sellerPayout) {
        totalRevenue += parseFloat(a.sellerPayout);
      }
    }
  }

  res.json(
    GetMySellerSummaryResponse.parse({
      totalListings: listings.length,
      openListings: listings.filter((l) => l.status === "open").length,
      closedListings: listings.filter((l) => l.status === "closed").length,
      pendingShipments,
      missedDeliveries: profile?.missedDeliveryCount ?? 0,
      totalRevenue,
      activeEscrowValue,
      blacklisted: profile?.blacklisted ?? false,
    }),
  );
});

export default router;
