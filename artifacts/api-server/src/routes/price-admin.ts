/**
 * Price terminal admin routes — protected by requireAuth + requireAdmin
 * (see router.use below). Only users with role "admin" can access these.
 * Admin role is never self-assignable; it must be set out-of-band (direct DB).
 */
import { Router, type IRouter } from "express";
import { db, ptMaterials, ptNonFerrousConfig, ptFerrousConfig } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  UpdateNonFerrousConfigBody,
  UpdateFerrousConfigBody,
  UpdateMandiRateBody,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

// All price-admin routes require an authenticated admin user.
router.use("/price-admin", requireAuth, requireAdmin);

// ─── Non-ferrous configs ──────────────────────────────────────────────────────

router.get("/price-admin/non-ferrous-configs", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: ptNonFerrousConfig.id,
      materialId: ptNonFerrousConfig.materialId,
      city: ptNonFerrousConfig.city,
      gradeDiscountFactor: ptNonFerrousConfig.gradeDiscountFactor,
      localAdjustmentInr: ptNonFerrousConfig.localAdjustmentInr,
      materialName: ptMaterials.name,
      grade: ptMaterials.grade,
    })
    .from(ptNonFerrousConfig)
    .innerJoin(ptMaterials, eq(ptNonFerrousConfig.materialId, ptMaterials.id))
    .orderBy(ptMaterials.displayOrder);

  res.json(
    rows.map((r) => ({
      ...r,
      gradeDiscountFactor: parseFloat(r.gradeDiscountFactor),
      localAdjustmentInr: parseFloat(r.localAdjustmentInr),
    })),
  );
});

router.patch(
  "/price-admin/non-ferrous-configs/:id",
  async (req, res): Promise<void> => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const parsed = UpdateNonFerrousConfigBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const updates: Record<string, string> = {};
    if (parsed.data.gradeDiscountFactor !== undefined) {
      const v = parsed.data.gradeDiscountFactor;
      if (v <= 0 || v > 1) {
        res.status(400).json({ error: "gradeDiscountFactor must be between 0 and 1" });
        return;
      }
      updates.gradeDiscountFactor = v.toFixed(4);
    }
    if (parsed.data.localAdjustmentInr !== undefined) {
      updates.localAdjustmentInr = parsed.data.localAdjustmentInr.toFixed(2);
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid fields to update" });
      return;
    }

    const [updated] = await db
      .update(ptNonFerrousConfig)
      .set(updates)
      .where(eq(ptNonFerrousConfig.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Config not found" });
      return;
    }

    const [mat] = await db
      .select()
      .from(ptMaterials)
      .where(eq(ptMaterials.id, updated.materialId));

    res.json({
      ...updated,
      materialName: mat?.name ?? "",
      grade: mat?.grade ?? "",
      gradeDiscountFactor: parseFloat(updated.gradeDiscountFactor),
      localAdjustmentInr: parseFloat(updated.localAdjustmentInr),
    });
  },
);

// ─── Ferrous configs ──────────────────────────────────────────────────────────

router.get("/price-admin/ferrous-configs", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: ptFerrousConfig.id,
      materialId: ptFerrousConfig.materialId,
      city: ptFerrousConfig.city,
      mandiReferenceRateInr: ptFerrousConfig.mandiReferenceRateInr,
      mandiUpdatedAt: ptFerrousConfig.mandiUpdatedAt,
      gradeSpreadInr: ptFerrousConfig.gradeSpreadInr,
      ifDemandPremiumInr: ptFerrousConfig.ifDemandPremiumInr,
      logisticsCostInr: ptFerrousConfig.logisticsCostInr,
      materialName: ptMaterials.name,
      grade: ptMaterials.grade,
    })
    .from(ptFerrousConfig)
    .innerJoin(ptMaterials, eq(ptFerrousConfig.materialId, ptMaterials.id))
    .orderBy(ptMaterials.displayOrder);

  res.json(
    rows.map((r) => ({
      ...r,
      mandiReferenceRateInr: parseFloat(r.mandiReferenceRateInr),
      gradeSpreadInr: parseFloat(r.gradeSpreadInr),
      ifDemandPremiumInr: parseFloat(r.ifDemandPremiumInr),
      logisticsCostInr: parseFloat(r.logisticsCostInr),
      mandiUpdatedAt: r.mandiUpdatedAt?.toISOString() ?? null,
    })),
  );
});

router.patch(
  "/price-admin/ferrous-configs/:id",
  async (req, res): Promise<void> => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const parsed = UpdateFerrousConfigBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const updates: Record<string, string> = {};
    if (parsed.data.gradeSpreadInr !== undefined)
      updates.gradeSpreadInr = parsed.data.gradeSpreadInr.toFixed(2);
    if (parsed.data.ifDemandPremiumInr !== undefined)
      updates.ifDemandPremiumInr = parsed.data.ifDemandPremiumInr.toFixed(2);
    if (parsed.data.logisticsCostInr !== undefined)
      updates.logisticsCostInr = parsed.data.logisticsCostInr.toFixed(2);

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid fields to update" });
      return;
    }

    const [updated] = await db
      .update(ptFerrousConfig)
      .set(updates)
      .where(eq(ptFerrousConfig.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Config not found" });
      return;
    }

    const [mat] = await db
      .select()
      .from(ptMaterials)
      .where(eq(ptMaterials.id, updated.materialId));

    res.json({
      ...updated,
      materialName: mat?.name ?? "",
      grade: mat?.grade ?? "",
      mandiReferenceRateInr: parseFloat(updated.mandiReferenceRateInr),
      gradeSpreadInr: parseFloat(updated.gradeSpreadInr),
      ifDemandPremiumInr: parseFloat(updated.ifDemandPremiumInr),
      logisticsCostInr: parseFloat(updated.logisticsCostInr),
      mandiUpdatedAt: updated.mandiUpdatedAt?.toISOString() ?? null,
    });
  },
);

// POST /price-admin/ferrous-configs/:id/mandi-rate — quick update for daily Mandi rate
router.post(
  "/price-admin/ferrous-configs/:id/mandi-rate",
  async (req, res): Promise<void> => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const parsed = UpdateMandiRateBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    if (parsed.data.mandiReferenceRateInr <= 0) {
      res.status(400).json({ error: "mandiReferenceRateInr must be positive" });
      return;
    }

    const [updated] = await db
      .update(ptFerrousConfig)
      .set({
        mandiReferenceRateInr: parsed.data.mandiReferenceRateInr.toFixed(2),
        mandiUpdatedAt: new Date(),
      })
      .where(eq(ptFerrousConfig.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Config not found" });
      return;
    }

    const [mat] = await db
      .select()
      .from(ptMaterials)
      .where(eq(ptMaterials.id, updated.materialId));

    res.json({
      ...updated,
      materialName: mat?.name ?? "",
      grade: mat?.grade ?? "",
      mandiReferenceRateInr: parseFloat(updated.mandiReferenceRateInr),
      gradeSpreadInr: parseFloat(updated.gradeSpreadInr),
      ifDemandPremiumInr: parseFloat(updated.ifDemandPremiumInr),
      logisticsCostInr: parseFloat(updated.logisticsCostInr),
      mandiUpdatedAt: updated.mandiUpdatedAt?.toISOString() ?? null,
    });
  },
);

export default router;
