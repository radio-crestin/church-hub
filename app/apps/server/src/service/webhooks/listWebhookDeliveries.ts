import { toWebhookDelivery, type WebhookDeliveryRow } from './toWebhookDelivery'
import type { WebhookDelivery } from './types'
import { getRawDatabase } from '../../db'

/** The webhook's last deliveries (at most `limit`), newest first. */
export function listWebhookDeliveries(
  webhookId: string,
  limit = 20,
): WebhookDelivery[] {
  return getRawDatabase()
    .query<WebhookDeliveryRow, [string, number]>(
      `SELECT * FROM webhook_deliveries WHERE webhook_id = ?
        ORDER BY id DESC LIMIT ?`,
    )
    .all(webhookId, limit)
    .map(toWebhookDelivery)
}
