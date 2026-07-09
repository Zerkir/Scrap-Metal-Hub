import { pgTable, serial, integer, numeric, timestamp, text, pgEnum } from "drizzle-orm/pg-core";
import { listingsTable } from "./listings";
import { demandsTable } from "./demands";

export const allocationStatusEnum = pgEnum("allocation_status", [
  "reserved",
  "escrowed",
  "shipped",
  "completed",
  "disputed",
  "resolved",
  "refunded",
  "cancelled",
  "failed_refunded",
]);

export const allocationsTable = pgTable("allocations", {
  id: serial("id").primaryKey(),
  demandId: integer("demand_id").notNull().references(() => demandsTable.id),
  listingId: integer("listing_id").notNull().references(() => listingsTable.id),
  quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
  pricePerTon: numeric("price_per_ton", { precision: 14, scale: 2 }).notNull(),
  escrowAmount: numeric("escrow_amount", { precision: 16, scale: 2 }).notNull(),
  sellerPayout: numeric("seller_payout", { precision: 16, scale: 2 }),
  deliveryDeadline: timestamp("delivery_deadline").notNull(),
  status: allocationStatusEnum("status").notNull().default("reserved"),
  disputeReason: text("dispute_reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Allocation = typeof allocationsTable.$inferSelect;
