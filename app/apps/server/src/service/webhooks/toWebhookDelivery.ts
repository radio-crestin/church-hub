import type { DeliveryFailure } from './deliveryFailure'
import type { WebhookDelivery, WebhookEventName } from './types'

export interface WebhookDeliveryRow {
  id: number
  webhook_id: string
  event_id: string
  event: string
  status_code: number | null
  ok: number
  error: string | null
  attempts: number
  duration_ms: number
  delivered_at: number
}

export function toWebhookDelivery(row: WebhookDeliveryRow): WebhookDelivery {
  return {
    id: row.id,
    webhookId: row.webhook_id,
    eventId: row.event_id,
    event: row.event as WebhookEventName,
    statusCode: row.status_code,
    ok: row.ok === 1,
    error: row.error as DeliveryFailure | null,
    attempts: row.attempts,
    durationMs: row.duration_ms,
    deliveredAt: new Date(row.delivered_at * 1000).toISOString(),
  }
}
