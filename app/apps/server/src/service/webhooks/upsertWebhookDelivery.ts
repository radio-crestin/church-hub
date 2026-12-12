import { toWebhookDelivery, type WebhookDeliveryRow } from './toWebhookDelivery'
import type { WebhookDelivery } from './types'
import { getRawDatabase } from '../../db'

/** How many deliveries each webhook keeps. */
const KEPT = 20

export type WebhookDeliveryOutcome = Omit<WebhookDelivery, 'id' | 'deliveredAt'>

/**
 * Records a delivery's final outcome and drops the webhook's older ones
 * beyond the last 20. A webhook deleted while it was being delivered keeps
 * nothing: returns null.
 */
export function upsertWebhookDelivery(
  outcome: WebhookDeliveryOutcome,
): WebhookDelivery | null {
  const db = getRawDatabase()
  const row = db
    .query<WebhookDeliveryRow, (string | number | null)[]>(
      `INSERT INTO webhook_deliveries (webhook_id, event_id, event,
         status_code, ok, error, attempts, duration_ms)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM webhooks WHERE id = ?)
       RETURNING *`,
    )
    .get(
      outcome.webhookId,
      outcome.eventId,
      outcome.event,
      outcome.statusCode,
      outcome.ok ? 1 : 0,
      outcome.error,
      outcome.attempts,
      outcome.durationMs,
      outcome.webhookId,
    )
  db.query(
    `DELETE FROM webhook_deliveries WHERE webhook_id = ? AND id NOT IN
       (SELECT id FROM webhook_deliveries WHERE webhook_id = ?
         ORDER BY id DESC LIMIT ?)`,
  ).run(outcome.webhookId, outcome.webhookId, KEPT)
  return row ? toWebhookDelivery(row) : null
}
