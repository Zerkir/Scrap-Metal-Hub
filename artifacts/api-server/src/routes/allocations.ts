import { Router, type IRouter } from "express";
import { eq, and, inArray } from "drizzle-orm";
import {
  db,
  pool,
  allocationsTable,
  listingsTable,
  demandsTable,
  usersTable,
  sellerProfilesTable,
} from "@workspace/db";
import {
  CreateAllocationBody,
  CreateAllocationResponse,
  GetMyBuyerAllocationsResponse,
  FundEscrowParams,
  FundEscrowResponse,
  MarkShippedParams,
  MarkShippedResponse,
  ConfirmReceiptParams,
  ConfirmReceiptResponse,
  RaiseDisputeParams,
  RaiseDisputeBody,
  RaiseDisputeResponse,
  CancelAllocationParams,
  CancelAllocationResponse,
} from "@workspace/api-zod";
import { requireAuth, requireBuyer, requireSeller, type AuthenticatedRequest } from "../middlewares/requireAuth";
import { checkAndFailExpiredAllocations } from "../lib/deadlineCheck";

const router: IRouter = Router();

function mapAlloc(a: {
  id: number; demandId: number; listingId: number; quantity: string;
  pricePerTon: string; escrowAmount: string; sellerPayout: string | null;
  deliveryDeadline: Date | string; status: string; disputeReason: string | null; createdAt: Date | string;
}) {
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

// ─── CREATE ALLOCATION (fully atomic with row-level locking) ───
router.post("/allocations", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const parsed = CreateAllocationBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { demandId, listingId, quantity, deliveryDeadline } = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock demand and listing rows to prevent concurrent over-reservation
    const demandResult = await client.query<{
      id: number; buyer_id: number; status: string;
      remaining_quantity_tons: string; min_price_per_ton: string; max_price_per_ton: string;
    }>(
      `SELECT id, buyer_id, status, remaining_quantity_tons, min_price_per_ton, max_price_per_ton
       FROM demands WHERE id = $1 FOR UPDATE`,
      [demandId],
    );
    if (demandResult.rows.length === 0 || demandResult.rows[0].buyer_id !== authReq.userId || demandResult.rows[0].status !== "open") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Demand not available" });
      return;
    }
    const demand = demandResult.rows[0];

    const listingResult = await client.query<{
      id: number; seller_id: number; status: string;
      remaining_quantity_tons: string; ask_price_per_ton: string;
      material: string; grade: string;
    }>(
      `SELECT id, seller_id, status, remaining_quantity_tons, ask_price_per_ton, material, grade
       FROM listings WHERE id = $1 FOR UPDATE`,
      [listingId],
    );
    if (listingResult.rows.length === 0 || listingResult.rows[0].status !== "open") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Listing not available" });
      return;
    }
    const listing = listingResult.rows[0];

    // Self-dealing guard: a user cannot reserve their own listing against their own demand.
    // This must hold even when the same user switches between buyer and seller terminals.
    if (demand.buyer_id === listing.seller_id) {
      await client.query("ROLLBACK");
      res.status(400).json({
        error: "Self-dealing not permitted: you cannot allocate your own listing against your own demand.",
      });
      return;
    }

    // Check seller not blacklisted
    const profileResult = await client.query<{ blacklisted: boolean }>(
      `SELECT blacklisted FROM seller_profiles WHERE user_id = $1`,
      [listing.seller_id],
    );
    if (profileResult.rows[0]?.blacklisted) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Seller is blacklisted" });
      return;
    }

    // Enforce price constraint: listing ask price must be within demand's declared band
    const askPrice = parseFloat(listing.ask_price_per_ton);
    const minPrice = parseFloat(demand.min_price_per_ton);
    const maxPrice = parseFloat(demand.max_price_per_ton);
    if (askPrice < minPrice || askPrice > maxPrice) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: `Listing ask price (${askPrice}) is outside demand price band (${minPrice}–${maxPrice})` });
      return;
    }

    // Quantity constraints
    const remainingListing = parseFloat(listing.remaining_quantity_tons);
    const remainingDemand = parseFloat(demand.remaining_quantity_tons);
    if (quantity > remainingListing) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: `Cannot reserve more than remaining listing quantity (${remainingListing} MT)` });
      return;
    }
    if (quantity > remainingDemand) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: `Cannot reserve more than remaining demand quantity (${remainingDemand} MT)` });
      return;
    }

    const escrowAmount = (quantity * askPrice * 1.01).toFixed(2);
    const sellerPayout = (quantity * askPrice * 0.99).toFixed(2);
    const deadline = deliveryDeadline
      ? new Date(deliveryDeadline)
      : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    // Decrement quantities
    await client.query(
      `UPDATE listings SET remaining_quantity_tons = remaining_quantity_tons - $1 WHERE id = $2`,
      [quantity.toFixed(3), listingId],
    );
    await client.query(
      `UPDATE demands SET remaining_quantity_tons = remaining_quantity_tons - $1 WHERE id = $2`,
      [quantity.toFixed(3), demandId],
    );

    // Insert allocation
    const allocResult = await client.query<{ id: number; created_at: Date; delivery_deadline: Date }>(
      `INSERT INTO allocations (demand_id, listing_id, quantity, price_per_ton, escrow_amount, seller_payout, delivery_deadline, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'reserved')
       RETURNING id, demand_id, listing_id, quantity, price_per_ton, escrow_amount, seller_payout, delivery_deadline, status, dispute_reason, created_at`,
      [demandId, listingId, quantity.toFixed(3), askPrice, escrowAmount, sellerPayout, deadline],
    );

    await client.query("COMMIT");

    const row = allocResult.rows[0] as Record<string, unknown>;
    res.status(201).json(
      CreateAllocationResponse.parse({
        id: row.id,
        demandId: row.demand_id,
        listingId: row.listing_id,
        quantity: parseFloat(row.quantity as string),
        pricePerTon: parseFloat(row.price_per_ton as string),
        escrowAmount: parseFloat(row.escrow_amount as string),
        sellerPayout: row.seller_payout ? parseFloat(row.seller_payout as string) : null,
        deliveryDeadline: (row.delivery_deadline as Date).toISOString(),
        status: row.status,
        disputeReason: null,
        createdAt: (row.created_at as Date).toISOString(),
      }),
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

// ─── GET BUYER'S ALLOCATIONS ───
router.get("/my/allocations", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const authReq = req as AuthenticatedRequest;
  const demands = await db.select().from(demandsTable).where(eq(demandsTable.buyerId, authReq.userId));
  const demandIds = demands.map((d) => d.id);
  if (demandIds.length === 0) { res.json([]); return; }

  const allocs = await db.select().from(allocationsTable).where(inArray(allocationsTable.demandId, demandIds));
  const detailed = await Promise.all(allocs.map(mapAllocDetail));
  res.json(GetMyBuyerAllocationsResponse.parse(detailed));
});

// ─── FUND ESCROW (reserved → escrowed) ───
router.post("/allocations/:id/escrow", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = FundEscrowParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [alloc] = await db.select().from(allocationsTable).where(eq(allocationsTable.id, params.data.id));
  if (!alloc) { res.status(404).json({ error: "Allocation not found" }); return; }
  if (alloc.status !== "reserved") { res.status(400).json({ error: "Can only fund escrow on reserved allocations" }); return; }

  const [demand] = await db.select().from(demandsTable).where(and(eq(demandsTable.id, alloc.demandId), eq(demandsTable.buyerId, authReq.userId)));
  if (!demand) { res.status(403).json({ error: "Forbidden" }); return; }

  const [updated] = await db.update(allocationsTable).set({ status: "escrowed" }).where(eq(allocationsTable.id, alloc.id)).returning();
  res.json(FundEscrowResponse.parse(mapAlloc(updated)));
});

// ─── MARK SHIPPED (escrowed → shipped) ───
router.post("/allocations/:id/ship", requireAuth, requireSeller, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = MarkShippedParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [alloc] = await db.select().from(allocationsTable).where(eq(allocationsTable.id, params.data.id));
  if (!alloc) { res.status(404).json({ error: "Allocation not found" }); return; }
  if (alloc.status !== "escrowed") { res.status(400).json({ error: "Can only ship escrowed allocations" }); return; }

  const [listing] = await db.select().from(listingsTable).where(and(eq(listingsTable.id, alloc.listingId), eq(listingsTable.sellerId, authReq.userId)));
  if (!listing) { res.status(403).json({ error: "Forbidden" }); return; }

  const [updated] = await db.update(allocationsTable).set({ status: "shipped" }).where(eq(allocationsTable.id, alloc.id)).returning();
  res.json(MarkShippedResponse.parse(mapAlloc(updated)));
});

// ─── CONFIRM RECEIPT (shipped → completed) ───
router.post("/allocations/:id/confirm", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = ConfirmReceiptParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [alloc] = await db.select().from(allocationsTable).where(eq(allocationsTable.id, params.data.id));
  if (!alloc) { res.status(404).json({ error: "Allocation not found" }); return; }
  if (alloc.status !== "shipped") { res.status(400).json({ error: "Can only confirm shipped allocations" }); return; }

  const [demand] = await db.select().from(demandsTable).where(and(eq(demandsTable.id, alloc.demandId), eq(demandsTable.buyerId, authReq.userId)));
  if (!demand) { res.status(403).json({ error: "Forbidden" }); return; }

  const [updated] = await db.update(allocationsTable).set({ status: "completed" }).where(eq(allocationsTable.id, alloc.id)).returning();
  res.json(ConfirmReceiptResponse.parse(mapAlloc(updated)));
});

// ─── RAISE DISPUTE ───
router.post("/allocations/:id/dispute", requireAuth, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = RaiseDisputeParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = RaiseDisputeBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [alloc] = await db.select().from(allocationsTable).where(eq(allocationsTable.id, params.data.id));
  if (!alloc) { res.status(404).json({ error: "Allocation not found" }); return; }
  if (!["reserved", "escrowed", "shipped"].includes(alloc.status)) {
    res.status(400).json({ error: "Can only dispute active allocations" }); return;
  }

  const [demand] = await db.select().from(demandsTable).where(eq(demandsTable.id, alloc.demandId));
  const [listing] = await db.select().from(listingsTable).where(eq(listingsTable.id, alloc.listingId));
  const isBuyer = demand?.buyerId === authReq.userId;
  const isSeller = listing?.sellerId === authReq.userId;
  if (!isBuyer && !isSeller) { res.status(403).json({ error: "Forbidden" }); return; }

  const [updated] = await db
    .update(allocationsTable)
    .set({ status: "disputed", disputeReason: parsed.data.reason })
    .where(eq(allocationsTable.id, alloc.id))
    .returning();
  res.json(RaiseDisputeResponse.parse(mapAlloc(updated)));
});

// ─── CANCEL ALLOCATION (pre-escrow only, atomic) ───
router.post("/allocations/:id/cancel", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = CancelAllocationParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const allocResult = await client.query<{
      id: number; demand_id: number; listing_id: number; quantity: string;
      price_per_ton: string; escrow_amount: string; seller_payout: string | null;
      delivery_deadline: Date; status: string; dispute_reason: string | null; created_at: Date;
    }>(
      `SELECT id, demand_id, listing_id, quantity, price_per_ton, escrow_amount, seller_payout,
              delivery_deadline, status, dispute_reason, created_at
       FROM allocations WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (allocResult.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Allocation not found" }); return;
    }
    const alloc = allocResult.rows[0];
    if (alloc.status !== "reserved") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Can only cancel reserved allocations (pre-escrow)" }); return;
    }

    // Verify buyer owns demand
    const demandResult = await client.query<{ id: number; buyer_id: number }>(
      `SELECT id, buyer_id FROM demands WHERE id = $1 FOR UPDATE`,
      [alloc.demand_id],
    );
    if (demandResult.rows.length === 0 || demandResult.rows[0].buyer_id !== authReq.userId) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "Forbidden" }); return;
    }

    // Restore listing and demand quantities atomically
    await client.query(
      `UPDATE listings SET remaining_quantity_tons = remaining_quantity_tons + $1 WHERE id = $2`,
      [alloc.quantity, alloc.listing_id],
    );
    await client.query(
      `UPDATE demands SET remaining_quantity_tons = remaining_quantity_tons + $1 WHERE id = $2`,
      [alloc.quantity, alloc.demand_id],
    );
    await client.query(`UPDATE allocations SET status = 'cancelled' WHERE id = $1`, [alloc.id]);

    await client.query("COMMIT");

    res.json(
      CancelAllocationResponse.parse({
        id: alloc.id,
        demandId: alloc.demand_id,
        listingId: alloc.listing_id,
        quantity: parseFloat(alloc.quantity),
        pricePerTon: parseFloat(alloc.price_per_ton),
        escrowAmount: parseFloat(alloc.escrow_amount),
        sellerPayout: alloc.seller_payout ? parseFloat(alloc.seller_payout) : null,
        deliveryDeadline: alloc.delivery_deadline.toISOString(),
        status: "cancelled",
        disputeReason: null,
        createdAt: alloc.created_at.toISOString(),
      }),
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

// ─── SELLER'S INCOMING ALLOCATIONS ───
router.get("/my/seller/allocations", requireAuth, requireSeller, async (req, res): Promise<void> => {
  await checkAndFailExpiredAllocations();
  const authReq = req as AuthenticatedRequest;
  const listings = await db.select().from(listingsTable).where(eq(listingsTable.sellerId, authReq.userId));
  const listingIds = listings.map((l) => l.id);
  if (listingIds.length === 0) { res.json([]); return; }

  const allocs = await db.select().from(allocationsTable).where(inArray(allocationsTable.listingId, listingIds));
  const detailed = await Promise.all(allocs.map(mapAllocDetail));
  res.json(detailed);
});

export default router;
