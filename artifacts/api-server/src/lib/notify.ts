/**
 * Notification fan-out for match/price-alert events.
 *
 * "in_app" is always written to the notifications table and shown in the UI.
 * "whatsapp" / "sms" are stubbed delivery points: until a real provider
 * (e.g. Twilio, WhatsApp Business API) is connected, we only log the intent
 * — never a live send — so the trigger logic can be wired end-to-end now
 * without accidentally messaging anyone.
 */
import { db, notificationsTable } from "@workspace/db";
import { logger } from "./logger";

export interface NotifyInput {
  userId: number;
  type: "demand_match" | "price_alert";
  title: string;
  message: string;
  meta?: Record<string, unknown>;
}

export async function notifyUser(input: NotifyInput): Promise<void> {
  await db.insert(notificationsTable).values({
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    meta: input.meta ?? null,
  });

  // Stubbed external channels — logged only, never sent, until a provider
  // (e.g. Twilio/WhatsApp Business API) is connected via the integrations flow.
  logger.info(
    { userId: input.userId, type: input.type, channel: "whatsapp/sms (stub)" },
    `[stub] would notify user ${input.userId} via WhatsApp/SMS: "${input.title}" — ${input.message}`,
  );
}
