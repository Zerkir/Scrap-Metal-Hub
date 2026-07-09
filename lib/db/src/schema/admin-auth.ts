import { pgTable, serial, text, boolean, timestamp, integer } from "drizzle-orm/pg-core";

/**
 * Stores hashed one-time login codes for the hidden founder-only admin login.
 * This is fully separate from Clerk auth and the `users` table — admin access
 * is gated purely by a hardcoded allowed email (ADMIN_EMAIL secret) plus a
 * short-lived emailed OTP code.
 */
export const adminOtpCodesTable = pgTable("admin_otp_codes", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  consumed: boolean("consumed").notNull().default(false),
  // Failed verification attempts against this code. Once this hits
  // MAX_VERIFY_ATTEMPTS (see routes/admin-auth.ts) the code is locked out,
  // bounding brute-force guesses against the 6-digit OTP.
  failedAttempts: integer("failed_attempts").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type AdminOtpCode = typeof adminOtpCodesTable.$inferSelect;
