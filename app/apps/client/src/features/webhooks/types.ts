/** One event's final outcome at a webhook, after its retries. */
export interface WebhookDelivery {
  id: number
  webhookId: string
  eventId: string
  event: string
  /** The receiver's last HTTP status; null when none answered. */
  statusCode: number | null
  ok: boolean
  /** Why none answered, as a category (deliveries.failure.* texts). */
  error: string | null
  attempts: number
  durationMs: number
  deliveredAt: string
}

/**
 * A webhook as the server returns it: never its URL (it can carry a token)
 * nor its secret; the URL's scheme and host only.
 */
export interface Webhook {
  id: string
  name: string
  /** `https://hooks.slack.com/…`; null once it must be entered again. */
  maskedUrl: string | null
  hasUrl: boolean
  events: string[]
  isEnabled: boolean
  hasSecret: boolean
  lastDelivery: WebhookDelivery | null
}

/** What a save sends; an empty URL or secret keeps the saved one. */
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
