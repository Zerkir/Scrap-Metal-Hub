import { Router, type IRouter } from "express";
import { eq, and, ne, sql } from "drizzle-orm";
import {
  db,
  listingsTable,
  demandsTable,
  sellerProfilesTable,
  allocationsTable,
  priceAlertsTable,
  notificationsTable,
  usersTable,
} from "@workspace/db";
import {
  GetMarketActivityQueryParams,
  GetPriceDistributionQueryParams,
  GetPriceTrendQueryParams,
  ExportListingsQueryParams,
  CreatePriceAlertBody,
  DeletePriceAlertParams,
  MarkNotificationReadParams,
} from "@workspace/api-zod";
import { requireAuth, requireTrader, requireBuyer, type AuthenticatedRequest } from "../middlewares/requireAuth";
import { notifyUser } from "../lib/notify";

const router: IRouter = Router();

// ─── GET /market/activity ───────────────────────────────────────────────────
// Anonymized count only — never returns identities of the other side.
router.get("/market/activity", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const parsed = GetMarketActivityQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { material, side } = parsed.data;

  let count: number;
  if (side === "buyers") {
    // Sellers see how many distinct buyers currently have open demand for this material.
    const rows = await db
      .select({ buyerId: demandsTable.buyerId })
      .from(demandsTable)
      .where(and(eq(demandsTable.material, material), eq(demandsTable.status, "open")));
    count = new Set(rows.map((r) => r.buyerId).filter((id) => id !== authReq.userId)).size;
  } else {
    // Buyers see how many distinct sellers currently have open listings for this material.
    const rows = await db
      .select({ sellerId: listingsTable.sellerId })
      .from(listingsTable)
      .where(and(eq(listingsTable.material, material), eq(listingsTable.status, "open")));
    count = new Set(rows.map((r) => r.sellerId).filter((id) => id !== authReq.userId)).size;
  }

  res.json({ material, side, count });
});

// ─── GET /market/price-distribution ────────────────────────────────────────
// Buyer-only: exposes the raw spread of open seller ask prices. Sellers must
// never see this — it would leak competitor pricing directly.
router.get("/market/price-distribution", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const parsed = GetPriceDistributionQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { material, grade } = parsed.data;

  const blacklistedProfiles = await db
    .select()
    .from(sellerProfilesTable)
    .where(eq(sellerProfilesTable.blacklisted, true));
  const blacklistedIds = new Set(blacklistedProfiles.map((p) => p.userId));

  const rows = await db
    .select()
    .from(listingsTable)
    .where(and(eq(listingsTable.material, material), eq(listingsTable.grade, grade), eq(listingsTable.status, "open")));

  const prices = rows
    .filter((l) => !blacklistedIds.has(l.sellerId) && parseFloat(l.remainingQuantityTons) > 0)
    .map((l) => parseFloat(l.askPricePerTon))
    .sort((a, b) => a - b);

  if (prices.length === 0) {
    res.json({ material, grade, count: 0, minPricePerTon: 0, maxPricePerTon: 0, medianPricePerTon: 0, avgPricePerTon: 0, prices: [] });
    return;
  }

  const mid = Math.floor(prices.length / 2);
  const median = prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];
  const avg = prices.reduce((s, p) => s + p, 0) / prices.length;

  res.json({
    material,
    grade,
    count: prices.length,
    minPricePerTon: prices[0],
    maxPricePerTon: prices[prices.length - 1],
    medianPricePerTon: parseFloat(median.toFixed(2)),
    avgPricePerTon: parseFloat(avg.toFixed(2)),
    prices,
  });
});

// ─── GET /market/price-trend ───────────────────────────────────────────────
// Built from completed allocations (real transactions), NOT the price-terminal
// reference history. Empty result until real transactions accumulate.
router.get("/market/price-trend", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const parsed = GetPriceTrendQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { material, grade, days = 30 } = parsed.data;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const rows = await db
    .select({
      date: sql<string>`date_trunc('day', ${allocationsTable.createdAt})`,
      avgPrice: sql<string>`avg(${allocationsTable.pricePerTon})`,
      cnt: sql<string>`count(*)`,
    })
    .from(allocationsTable)
    .innerJoin(listingsTable, eq(allocationsTable.listingId, listingsTable.id))
    .where(
      and(
        eq(listingsTable.material, material),
        eq(listingsTable.grade, grade),
        eq(allocationsTable.status, "completed"),
        sql`${allocationsTable.createdAt} >= ${since}`,
      ),
    )
    .groupBy(sql`date_trunc('day', ${allocationsTable.createdAt})`)
    .orderBy(sql`date_trunc('day', ${allocationsTable.createdAt})`);

  res.json(
    rows.map((r) => ({
      date: new Date(r.date).toISOString(),
      avgPricePerTon: parseFloat(parseFloat(r.avgPrice).toFixed(2)),
      allocationCount: parseInt(r.cnt, 10),
    })),
  );
});

// ─── GET /listings/export ───────────────────────────────────────────────────
// Buyer-only: dumps every open listing across all sellers, including seller
// names and ask prices. This must never be reachable by a seller account.
router.get("/listings/export", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const parsed = ExportListingsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const conditions = [eq(listingsTable.status, "open")];
  if (parsed.data.material) conditions.push(eq(listingsTable.material, parsed.data.material));

  const rows = await db
    .select({ listing: listingsTable })
    .from(listingsTable)
    .where(and(...conditions));

  const sellers = await db.select().from(usersTable);
  const sellerMap = Object.fromEntries(sellers.map((s) => [s.id, s.name]));

  res.json(
    rows.map(({ listing: l }) => ({
      id: l.id,
      sellerId: l.sellerId,
      sellerName: sellerMap[l.sellerId] ?? "Unknown",
      material: l.material,
      grade: l.grade,
      quantityTons: parseFloat(l.quantityTons),
      remainingQuantityTons: parseFloat(l.remainingQuantityTons),
      askPricePerTon: parseFloat(l.askPricePerTon),
      availableUntil: l.availableUntil instanceof Date ? l.availableUntil.toISOString() : l.availableUntil,
      status: l.status,
      createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt,
    })),
  );
});

// ─── Price alerts ───────────────────────────────────────────────────────────
function mapAlert(a: typeof priceAlertsTable.$inferSelect) {
  return {
    id: a.id,
    buyerId: a.buyerId,
    material: a.material,
    grade: a.grade,
    targetPricePerTon: parseFloat(a.targetPricePerTon),
    triggered: a.triggered,
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : a.createdAt,
  };
}

router.get("/my/price-alerts", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const alerts = await db.select().from(priceAlertsTable).where(eq(priceAlertsTable.buyerId, authReq.userId));
  res.json(alerts.map(mapAlert));
});

router.post("/my/price-alerts", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const parsed = CreatePriceAlertBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [alert] = await db
    .insert(priceAlertsTable)
    .values({
      buyerId: authReq.userId,
      material: parsed.data.material,
      grade: parsed.data.grade,
      targetPricePerTon: parsed.data.targetPricePerTon.toString(),
    })
    .returning();

  res.status(201).json(mapAlert(alert));
});

router.delete("/my/price-alerts/:id", requireAuth, requireBuyer, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeletePriceAlertParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  await db
    .delete(priceAlertsTable)
    .where(and(eq(priceAlertsTable.id, params.data.id), eq(priceAlertsTable.buyerId, authReq.userId)));
  res.status(204).send();
});

/**
 * Opportunistically checks all untriggered price alerts against the current
 * average open-listing price for their material+grade. Called on relevant
 * buyer GET routes since there is no cron infra in this project.
 */
export async function checkPriceAlerts(): Promise<void> {
  const alerts = await db.select().from(priceAlertsTable).where(eq(priceAlertsTable.triggered, false));
  if (alerts.length === 0) return;

  for (const alert of alerts) {
    const rows = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.material, alert.material), eq(listingsTable.grade, alert.grade), eq(listingsTable.status, "open")));

    if (rows.length === 0) continue;
    const avg = rows.reduce((s, l) => s + parseFloat(l.askPricePerTon), 0) / rows.length;
    const target = parseFloat(alert.targetPricePerTon);

    if (avg <= target) {
      await db.update(priceAlertsTable).set({ triggered: true }).where(eq(priceAlertsTable.id, alert.id));
      await notifyUser({
        userId: alert.buyerId,
        type: "price_alert",
        title: `Price alert: ${alert.material} (${alert.grade})`,
        message: `Average listed price ₹${avg.toFixed(0)}/ton has crossed your target of ₹${target.toFixed(0)}/ton.`,
        meta: { material: alert.material, grade: alert.grade, avgPricePerTon: avg, targetPricePerTon: target },
      });
    }
  }
}

// ─── Notifications ──────────────────────────────────────────────────────────
router.get("/my/notifications", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  await checkPriceAlerts();

  const rows = await db
    .select()
    .from(notificationsTable)
    .where(eq(notificationsTable.userId, authReq.userId))
    .orderBy(sql`${notificationsTable.createdAt} desc`);

  res.json(
    rows.map((n) => ({
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      message: n.message,
      meta: n.meta ?? null,
      read: n.read,
      createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : n.createdAt,
    })),
  );
});

router.post("/my/notifications/:id/read", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = MarkNotificationReadParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }

  const [updated] = await db
    .update(notificationsTable)
    .set({ read: true })
    .where(and(eq(notificationsTable.id, params.data.id), eq(notificationsTable.userId, authReq.userId)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Notification not found" }); return; }

  res.json({
    id: updated.id,
    userId: updated.userId,
    type: updated.type,
    title: updated.title,
    message: updated.message,
    meta: updated.meta ?? null,
    read: updated.read,
    createdAt: updated.createdAt instanceof Date ? updated.createdAt.toISOString() : updated.createdAt,
  });
});

export default router;
