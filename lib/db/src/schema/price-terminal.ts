import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
  numeric,
  unique,
} from "drizzle-orm/pg-core";

// ─── Materials master ───────────────────────────────────────────────────────
export const ptMaterials = pgTable("pt_materials", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").$type<"ferrous" | "non_ferrous">().notNull(),
  grade: text("grade").notNull(),
  active: boolean("active").notNull().default(true),
  displayOrder: integer("display_order").notNull().default(0),
});

export type PtMaterial = typeof ptMaterials.$inferSelect;

// ─── Non-ferrous config (per material + city) ────────────────────────────────
// Yard Rate (₹/kg) = (LME_Cash_USD_per_tonne × USD_INR / 1000) × gradeDiscountFactor + localAdjustmentInr
export const ptNonFerrousConfig = pgTable(
  "pt_non_ferrous_config",
  {
    id: serial("id").primaryKey(),
    materialId: integer("material_id")
      .notNull()
      .references(() => ptMaterials.id),
    city: text("city").notNull().default("Hyderabad"),
    /** e.g. 0.88 means 88% of LME cash price */
    gradeDiscountFactor: numeric("grade_discount_factor", {
      precision: 8,
      scale: 4,
    }).notNull(),
    /** ± ₹/kg local market adjustment */
    localAdjustmentInr: numeric("local_adjustment_inr", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0"),
  },
  (t) => [unique("pt_nf_config_mat_city_uniq").on(t.materialId, t.city)],
);

export type PtNonFerrousConfig = typeof ptNonFerrousConfig.$inferSelect;

// ─── Ferrous config (per material + city) ────────────────────────────────────
// Yard Rate (₹/kg) = mandiReferenceRateInr + gradeSpreadInr + ifDemandPremiumInr − logisticsCostInr
export const ptFerrousConfig = pgTable(
  "pt_ferrous_config",
  {
    id: serial("id").primaryKey(),
    materialId: integer("material_id")
      .notNull()
      .references(() => ptMaterials.id),
    city: text("city").notNull().default("Hyderabad"),
    /** Mandi Gobindgarh reference rate ₹/kg — entered manually daily */
    mandiReferenceRateInr: numeric("mandi_reference_rate_inr", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0"),
    mandiUpdatedAt: timestamp("mandi_updated_at"),
    /** Grade differential ± ₹/kg */
    gradeSpreadInr: numeric("grade_spread_inr", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0"),
    /** Seasonal induction-furnace demand premium ₹/kg */
    ifDemandPremiumInr: numeric("if_demand_premium_inr", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0"),
    /** Logistics deduction ₹/kg to nearest mill */
    logisticsCostInr: numeric("logistics_cost_inr", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0"),
  },
  (t) => [unique("pt_f_config_mat_city_uniq").on(t.materialId, t.city)],
);

export type PtFerrousConfig = typeof ptFerrousConfig.$inferSelect;

// ─── Price history (for sparklines & change calculation) ────────────────────
export const ptPriceHistory = pgTable("pt_price_history", {
  id: serial("id").primaryKey(),
  materialId: integer("material_id")
    .notNull()
    .references(() => ptMaterials.id),
  city: text("city").notNull().default("Hyderabad"),
  priceInrPerKg: numeric("price_inr_per_kg", {
    precision: 10,
    scale: 2,
  }).notNull(),
  recordedAt: timestamp("recorded_at").defaultNow().notNull(),
});

export type PtPriceHistory = typeof ptPriceHistory.$inferSelect;
