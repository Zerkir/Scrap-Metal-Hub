import { Router, type IRouter } from "express";
import { db, ptMaterials, ptNonFerrousConfig, ptFerrousConfig, ptPriceHistory } from "@workspace/db";
import { eq, and, gte, desc, asc, ilike } from "drizzle-orm";
import { GetPriceEstimateQueryParams } from "@workspace/api-zod";
import { requireAuth, requireTrader } from "../middlewares/requireAuth";

const router: IRouter = Router();

// ─── LME Rate Cache ───────────────────────────────────────────────────────────
// Source hierarchy:
//   1. metals-api.com live feed  (if METALS_API_KEY is set)
//   2. Updated reference values  (July 2026 market; isMock = true)
//
// Symbols on metals-api.com (global spot, USD per troy oz → convert to USD/tonne):
//   XCU=Copper, ALU=Aluminium, ZNC=Zinc, LPB=Lead, NI=Nickel
// 1 metric tonne = 32,150.746 troy oz

interface LmeCache {
  rates: Record<string, number>; // USD / metric tonne
  cachedAt: Date;
  source: string;
  isMock: boolean;
}

let lmeCache: LmeCache | null = null;
const LME_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// Updated July 2026 reference values (used when no live API key is set)
const LME_REFERENCE_RATES: Record<string, number> = {
  Copper:    13_400, // USD/tonne — LME cash, approx July 2026
  Aluminium:  2_480,
  Lead:       1_940,
  Zinc:       2_680,
  Nickel:    16_200,
};

// metals-api.com symbol → material name mapping
const METALS_API_SYMBOLS: Record<string, string> = {
  XCU: "Copper",
  ALU: "Aluminium",
  ZNC: "Zinc",
  LPB: "Lead",
  NI:  "Nickel",
};
const TROY_OZ_PER_TONNE = 32_150.746;

async function fetchLiveRates(apiKey: string): Promise<Record<string, number>> {
  const symbols = Object.keys(METALS_API_SYMBOLS).join(",");
  const url = `https://metals-api.com/api/latest?access_key=${apiKey}&base=USD&symbols=${symbols}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`metals-api.com responded ${res.status}`);
  const data = (await res.json()) as {
    success: boolean;
    rates?: Record<string, number>;
    error?: { info: string };
  };
  if (!data.success || !data.rates) {
    throw new Error(data.error?.info ?? "metals-api.com returned non-success");
  }
  // metals-api returns rate = units of metal per 1 USD (troy oz / USD)
  // → USD/tonne = TROY_OZ_PER_TONNE / (rate * TROY_OZ_PER_TONNE) ... no
  // Actually: rate[XCU] = troy_oz of copper per 1 USD
  // price_usd_per_troy_oz = 1 / rate[XCU]
  // price_usd_per_tonne  = price_usd_per_troy_oz * TROY_OZ_PER_TONNE
  const result: Record<string, number> = {};
  for (const [symbol, materialName] of Object.entries(METALS_API_SYMBOLS)) {
    const ratePerUsd = data.rates[symbol];
    if (ratePerUsd && ratePerUsd > 0) {
      result[materialName] = parseFloat(((1 / ratePerUsd) * TROY_OZ_PER_TONNE).toFixed(2));
    }
  }
  return result;
}

async function getLmeRates(): Promise<LmeCache> {
  if (lmeCache && Date.now() - lmeCache.cachedAt.getTime() < LME_CACHE_TTL_MS) {
    return lmeCache;
  }

  const apiKey = process.env.METALS_API_KEY;
  if (apiKey) {
    try {
      const rates = await fetchLiveRates(apiKey);
      // Fill in any missing metals from reference (in case the symbol isn't on the free tier)
      for (const [metal, refRate] of Object.entries(LME_REFERENCE_RATES)) {
        if (!rates[metal]) rates[metal] = refRate;
      }
      lmeCache = { rates, cachedAt: new Date(), source: "metals-api.com", isMock: false };
      return lmeCache;
    } catch (err) {
      console.error("[prices] metals-api.com fetch failed, falling back to reference rates:", err);
    }
  }

  // Fallback: updated reference values
  lmeCache = {
    rates: { ...LME_REFERENCE_RATES },
    cachedAt: new Date(),
    source: "reference-July2026",
    isMock: true,
  };
  return lmeCache;
}

// ─── Forex cache ─────────────────────────────────────────────────────────────
interface ForexCache {
  usdInr: number;
  cachedAt: Date;
  source: string;
}
let forexCache: ForexCache | null = null;
const FOREX_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

async function getUsdInrRate(): Promise<ForexCache> {
  if (forexCache && Date.now() - forexCache.cachedAt.getTime() < FOREX_CACHE_TTL_MS) {
    return forexCache;
  }
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    if (!res.ok) throw new Error(`Forex API responded ${res.status}`);
    const data = (await res.json()) as { rates: Record<string, number> };
    const usdInr = data.rates["INR"];
    if (!usdInr) throw new Error("INR rate missing from forex response");
    forexCache = { usdInr, cachedAt: new Date(), source: "open.er-api.com" };
    return forexCache;
  } catch {
    // Fallback to approximate 2026 rate so the terminal keeps running
    const fallback: ForexCache = {
      usdInr: 86.0,
      cachedAt: new Date(),
      source: "mock-fallback",
    };
    forexCache = fallback;
    return fallback;
  }
}

// Minimum interval between new snapshot inserts — small enough that several
// ticks per hour accumulate, giving meaningful High/Low/Change within a day.
const SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

// ─── GET /prices/materials ───────────────────────────────────────────────────
router.get("/prices/materials", async (_req, res): Promise<void> => {
  const materials = await db
    .select()
    .from(ptMaterials)
    .where(eq(ptMaterials.active, true))
    .orderBy(ptMaterials.displayOrder);
  res.json(materials);
});

// ─── GET /prices/forex ───────────────────────────────────────────────────────
router.get("/prices/forex", async (_req, res): Promise<void> => {
  const rate = await getUsdInrRate();
  res.json({
    usdInr: rate.usdInr,
    source: rate.source,
    cachedAt: rate.cachedAt.toISOString(),
  });
});

// ─── GET /prices/lme ────────────────────────────────────────────────────────
router.get("/prices/lme", async (_req, res): Promise<void> => {
  const lme = await getLmeRates();
  res.json({
    source: lme.source,
    isMock: lme.isMock,
    rates: lme.rates,
    updatedAt: lme.cachedAt.toISOString(),
  });
});

// ─── GET /prices/:city/current ──────────────────────────────────────────────
router.get("/prices/:city/current", async (req, res): Promise<void> => {
  const city = req.params.city;

  // Fetch forex and LME concurrently
  const [forex, lme] = await Promise.all([getUsdInrRate(), getLmeRates()]);
  const usdInr = forex.usdInr;

  const materials = await db
    .select()
    .from(ptMaterials)
    .where(eq(ptMaterials.active, true))
    .orderBy(ptMaterials.displayOrder);

  const now = new Date();

  // Calendar-day window (local IST ≈ UTC+5:30; use UTC date boundary as proxy)
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const snapshotCutoff = new Date(now.getTime() - SNAPSHOT_INTERVAL_MS);

  const priceRows = [];

  for (const mat of materials) {
    let rateInrPerKg: number;
    let calcDetail: Record<string, number | null>;

    if (mat.type === "non_ferrous") {
      const [config] = await db
        .select()
        .from(ptNonFerrousConfig)
        .where(
          and(
            eq(ptNonFerrousConfig.materialId, mat.id),
            eq(ptNonFerrousConfig.city, city),
          ),
        );
      if (!config) continue;

      const lmePriceUsd = lme.rates[mat.name] ?? 0;
      const discountFactor = parseFloat(config.gradeDiscountFactor);
      const localAdj = parseFloat(config.localAdjustmentInr);
      const baseRateInr = (lmePriceUsd * usdInr) / 1000;

      rateInrPerKg = parseFloat((baseRateInr * discountFactor + localAdj).toFixed(2));

      calcDetail = {
        baseRateInr: parseFloat(baseRateInr.toFixed(2)),
        forexRate: parseFloat(usdInr.toFixed(4)),
        lmePriceUsd,
        gradeDiscountFactor: discountFactor,
        localAdjustmentInr: localAdj,
        gradeSpreadInr: null,
        ifDemandPremiumInr: null,
        logisticsCostInr: null,
        mandiReferenceRateInr: null,
      };
    } else {
      // ferrous
      const [config] = await db
        .select()
        .from(ptFerrousConfig)
        .where(
          and(
            eq(ptFerrousConfig.materialId, mat.id),
            eq(ptFerrousConfig.city, city),
          ),
        );
      if (!config) continue;

      const mandiRate = parseFloat(config.mandiReferenceRateInr);
      const gradeSpread = parseFloat(config.gradeSpreadInr);
      const ifPremium = parseFloat(config.ifDemandPremiumInr);
      const logistics = parseFloat(config.logisticsCostInr);

      rateInrPerKg = parseFloat(
        (mandiRate + gradeSpread + ifPremium - logistics).toFixed(2),
      );

      calcDetail = {
        baseRateInr: parseFloat(mandiRate.toFixed(2)),
        forexRate: null,
        lmePriceUsd: null,
        gradeDiscountFactor: null,
        localAdjustmentInr: null,
        gradeSpreadInr: gradeSpread,
        ifDemandPremiumInr: ifPremium,
        logisticsCostInr: logistics,
        mandiReferenceRateInr: mandiRate,
      };
    }

    // ── Change vs. day-open price ──────────────────────────────────────────
    // Use the OLDEST snapshot from today (UTC midnight) as the day-open
    // baseline. This gives a meaningful intraday Δ even when LME only updates
    // once per day. Falls back to the most recent snapshot if no data yet today.
    const [dayOpenSnapshot] = await db
      .select()
      .from(ptPriceHistory)
      .where(
        and(
          eq(ptPriceHistory.materialId, mat.id),
          eq(ptPriceHistory.city, city),
          gte(ptPriceHistory.recordedAt, todayStart),
        ),
      )
      .orderBy(asc(ptPriceHistory.recordedAt))
      .limit(1);

    const [prevSnapshot] = dayOpenSnapshot
      ? [dayOpenSnapshot]
      : await db
          .select()
          .from(ptPriceHistory)
          .where(
            and(
              eq(ptPriceHistory.materialId, mat.id),
              eq(ptPriceHistory.city, city),
            ),
          )
          .orderBy(desc(ptPriceHistory.recordedAt))
          .limit(1);

    const openRate = prevSnapshot
      ? parseFloat(prevSnapshot.priceInrPerKg)
      : rateInrPerKg;
    const changeInr = parseFloat((rateInrPerKg - openRate).toFixed(2));
    const changePct =
      openRate !== 0
        ? parseFloat(((changeInr / openRate) * 100).toFixed(2))
        : 0;

    // ── Day high / low from last 24 h ─────────────────────────────────────
    const dayHistory = await db
      .select()
      .from(ptPriceHistory)
      .where(
        and(
          eq(ptPriceHistory.materialId, mat.id),
          eq(ptPriceHistory.city, city),
          gte(ptPriceHistory.recordedAt, oneDayAgo),
        ),
      );

    const allRates = dayHistory
      .map((h) => parseFloat(h.priceInrPerKg))
      .concat([rateInrPerKg]);
    const dayHighInr = parseFloat(Math.max(...allRates).toFixed(2));
    const dayLowInr = parseFloat(Math.min(...allRates).toFixed(2));

    // ── Throttled snapshot insert ─────────────────────────────────────────
    const recentSnapshots = await db
      .select()
      .from(ptPriceHistory)
      .where(
        and(
          eq(ptPriceHistory.materialId, mat.id),
          eq(ptPriceHistory.city, city),
          gte(ptPriceHistory.recordedAt, snapshotCutoff),
        ),
      )
      .limit(1);

    if (recentSnapshots.length === 0) {
      await db.insert(ptPriceHistory).values({
        materialId: mat.id,
        city,
        priceInrPerKg: rateInrPerKg.toFixed(2),
        recordedAt: now,
      });
    }

    priceRows.push({
      materialId: mat.id,
      name: mat.name,
      type: mat.type,
      grade: mat.grade,
      city,
      rateInrPerKg,
      changeInr,
      changePct,
      dayHighInr,
      dayLowInr,
      lastUpdated: now.toISOString(),
      calcDetail,
      priceSource: lme.isMock ? ("mock" as const) : ("live" as const),
      lmeSyncedAt: lme.cachedAt.toISOString(),
    });
  }

  res.json(priceRows);
});

// ─── GET /prices/estimate ───────────────────────────────────────────────────
// Live reference-price valuation for a seller creating a listing. Always
// derived from the price-terminal's own reference config — never from
// another seller's actual ask price.
router.get("/prices/estimate", requireAuth, requireTrader, async (req, res): Promise<void> => {
  const parsed = GetPriceEstimateQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { material, grade, quantityTons, city } = parsed.data;
  const resolvedCity = city ?? "Hyderabad";

  const [mat] = await db
    .select()
    .from(ptMaterials)
    .where(and(eq(ptMaterials.active, true), ilike(ptMaterials.name, `%${material}%`)))
    .limit(1);

  if (!mat) {
    res.status(404).json({ error: `No reference pricing found for material "${material}"` });
    return;
  }

  const [forex, lme] = await Promise.all([getUsdInrRate(), getLmeRates()]);
  let rateInrPerKg: number;

  if (mat.type === "non_ferrous") {
    const [config] = await db
      .select()
      .from(ptNonFerrousConfig)
      .where(and(eq(ptNonFerrousConfig.materialId, mat.id), eq(ptNonFerrousConfig.city, resolvedCity)));
    if (!config) { res.status(404).json({ error: `No reference pricing configured for "${mat.name}" in ${resolvedCity}` }); return; }
    const lmePriceUsd = lme.rates[mat.name] ?? 0;
    const baseRateInr = (lmePriceUsd * forex.usdInr) / 1000;
    rateInrPerKg = baseRateInr * parseFloat(config.gradeDiscountFactor) + parseFloat(config.localAdjustmentInr);
  } else {
    const [config] = await db
      .select()
      .from(ptFerrousConfig)
      .where(and(eq(ptFerrousConfig.materialId, mat.id), eq(ptFerrousConfig.city, resolvedCity)));
    if (!config) { res.status(404).json({ error: `No reference pricing configured for "${mat.name}" in ${resolvedCity}` }); return; }
    rateInrPerKg =
      parseFloat(config.mandiReferenceRateInr) +
      parseFloat(config.gradeSpreadInr) +
      parseFloat(config.ifDemandPremiumInr) -
      parseFloat(config.logisticsCostInr);
  }

  const estimatedRatePerTon = parseFloat((rateInrPerKg * 1000).toFixed(2));
  const estimatedTotalValue = parseFloat((estimatedRatePerTon * quantityTons).toFixed(2));

  res.json({
    material,
    grade,
    quantityTons,
    estimatedRatePerTon,
    estimatedTotalValue,
    city: resolvedCity,
    source: `price-terminal reference (${mat.name}, ${resolvedCity})`,
  });
});

// ─── GET /prices/:materialId/history/:city/:days ─────────────────────────────
router.get(
  "/prices/:materialId/history/:city/:days",
  async (req, res): Promise<void> => {
    const materialId = parseInt(req.params.materialId, 10);
    const city = req.params.city;
    const days = Math.min(parseInt(req.params.days, 10) || 30, 365);

    if (isNaN(materialId)) {
      res.status(400).json({ error: "Invalid materialId" });
      return;
    }

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const history = await db
      .select()
      .from(ptPriceHistory)
      .where(
        and(
          eq(ptPriceHistory.materialId, materialId),
          eq(ptPriceHistory.city, city),
          gte(ptPriceHistory.recordedAt, since),
        ),
      )
      .orderBy(ptPriceHistory.recordedAt);

    res.json(
      history.map((h) => ({
        recordedAt: h.recordedAt.toISOString(),
        priceInrPerKg: parseFloat(h.priceInrPerKg),
      })),
    );
  },
);

export default router;
