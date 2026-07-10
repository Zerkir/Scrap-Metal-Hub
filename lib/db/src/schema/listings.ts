import {
  pgTable,
  serial,
  integer,
  text,
  numeric,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const listingStatusEnum = pgEnum("listing_status", ["open", "closed"]);

export const listingsTable = pgTable("listings", {
  id: serial("id").primaryKey(),
  sellerId: integer("seller_id")
    .notNull()
    .references(() => usersTable.id),
  material: text("material").notNull(),
  grade: text("grade").notNull(),
  quantityTons: numeric("quantity_tons", { precision: 12, scale: 3 }).notNull(),
  remainingQuantityTons: numeric("remaining_quantity_tons", {
    precision: 12,
    scale: 3,
  }).notNull(),
  askPricePerTon: numeric("ask_price_per_ton", {
    precision: 14,
    scale: 2,
  }).notNull(),
  availableUntil: timestamp("available_until").notNull(),
  status: listingStatusEnum("status").notNull().default("open"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Listing = typeof listingsTable.$inferSelect;
