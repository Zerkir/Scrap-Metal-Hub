/**
 * Checks all allocations for missed delivery deadlines and auto-fails them.
 * Called on every dashboard load (no cron needed).
 */
import { db, allocationsTable, listingsTable, demandsTable, sellerProfilesTable } from "@workspace/db";
import { and, inArray, lt } from "drizzle-orm";
import { pool } from "@workspace/db";

export async function checkAndFailExpiredAllocations(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const now = new Date();

    // Lock and find expired allocations (reserved or escrowed, past deadline, not yet failed)
    const expiredResult = await client.query<{
      id: number;
      listing_id: number;
      demand_id: number;
      quantity: string;
      escrow_amount: string;
    }>(
      `SELECT id, listing_id, demand_id, quantity, escrow_amount
       FROM allocations
       WHERE status IN ('reserved', 'escrowed')
         AND delivery_deadline < $1
       FOR UPDATE`,
      [now],
    );

    for (const alloc of expiredResult.rows) {
      // Mark as failed_refunded
      await client.query(
        `UPDATE allocations SET status = 'failed_refunded' WHERE id = $1`,
        [alloc.id],
      );

      // Restore remaining quantity to listing
      await client.query(
        `UPDATE listings
         SET remaining_quantity_tons = remaining_quantity_tons + $1
         WHERE id = $2`,
        [alloc.quantity, alloc.listing_id],
      );

      // Restore remaining quantity to demand
      await client.query(
        `UPDATE demands
         SET remaining_quantity_tons = remaining_quantity_tons + $1
         WHERE id = $2`,
        [alloc.quantity, alloc.demand_id],
      );

      // Increment seller missedDeliveryCount
      const listingResult = await client.query<{ seller_id: number }>(
        `SELECT seller_id FROM listings WHERE id = $1`,
        [alloc.listing_id],
      );
      if (listingResult.rows.length > 0) {
        const sellerId = listingResult.rows[0].seller_id;
        await client.query(
          `UPDATE seller_profiles
           SET missed_delivery_count = missed_delivery_count + 1
           WHERE user_id = $1`,
          [sellerId],
        );
      }
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
