import { pgTable, serial, integer, text, numeric, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const demandStatusEnum = pgEnum("demand_status", ["open", "deleted"]);

export const demandsTable = pgTable("demands", {
  id: serial("id").primaryKey(),
  buyerId: integer("buyer_id").notNull().references(() => usersTable.id),
  material: text("material").notNull(),
  grade: text("grade").notNull(),
  quantityNeededTons: numeric("quantity_needed_tons", { precision: 12, scale: 3 }).notNull(),
  remainingQuantityTons: numeric("remaining_quantity_tons", { precision: 12, scale: 3 }).notNull(),
  minPricePerTon: numeric("min_price_per_ton", { precision: 14, scale: 2 }).notNull(),
  maxPricePerTon: numeric("max_price_per_ton", { precision: 14, scale: 2 }).notNull(),
  status: demandStatusEnum("status").notNull().default("open"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Demand = typeof demandsTable.$inferSelect;
