/** One event's final outcome at a webhook, after its retries. */
export interface WebhookDelivery {
  id: number
  webhookId: string
  eventId: string
  event: string
  /** The receiver's last HTTP status; null when none answered. */
  statusCode: number | null
  ok: boolean
  error: string | null
  attempts: number
  durationMs: number
  deliveredAt: string
}

/** A webhook as the server returns it: never its secret. */
export interface Webhook {
  id: string
  name: string
  url: string
  events: string[]
  isEnabled: boolean
  hasSecret: boolean
  lastDelivery: WebhookDelivery | null
}

/** What a save sends; an empty secret keeps the saved one (same URL). */
export interface WebhookInput {
  name: string
  url: string
  secret: string
  events: string[]
}

/** The events a webhook can receive, grouped (GET /api/webhooks/events). */
export interface WebhookEventGroup {
  id: string
  events: string[]
}
