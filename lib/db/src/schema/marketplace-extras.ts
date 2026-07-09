import { pgTable, serial, integer, text, numeric, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

// ─── Notifications ────────────────────────────────────────────────────────
// In-app notifications for both buyers and sellers. `channel` records where
// this was (or would be) delivered — "in_app" is always live; "whatsapp" and
// "sms" are stubbed delivery points (logged only, see lib/notify.ts) until a
// real provider is connected.
export const notificationsTable = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  type: text("type").$type<"demand_match" | "price_alert">().notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  meta: jsonb("meta"),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Notification = typeof notificationsTable.$inferSelect;

// ─── Price alerts (buyer-side) ─────────────────────────────────────────────
// A buyer sets a target price per material+grade. When the current average
// open-listing ask price crosses the target, a notification fires once
// (until the alert is reset by editing/re-creating it).
export const priceAlertsTable = pgTable("price_alerts", {
  id: serial("id").primaryKey(),
  buyerId: integer("buyer_id").notNull().references(() => usersTable.id),
  material: text("material").notNull(),
  grade: text("grade").notNull(),
  targetPricePerTon: numeric("target_price_per_ton", { precision: 14, scale: 2 }).notNull(),
  triggered: boolean("triggered").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type PriceAlert = typeof priceAlertsTable.$inferSelect;
