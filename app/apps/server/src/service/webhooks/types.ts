import type { LiveEvent, LiveEventName } from '../live-events'

/** What a webhook sends that isn't a live event: Send test. */
export const WEBHOOK_TEST_EVENT = 'webhook.test'

export type WebhookEventName = LiveEventName | typeof WEBHOOK_TEST_EVENT

/** The JSON body of a POST: the LiveEvent exactly, or a test built alike. */
export type WebhookPayload = Omit<LiveEvent, 'event'> & {
  event: WebhookEventName
}

/** A webhook as stored, its secret opened. */
export interface Webhook {
  id: string
  name: string
  url: string
  /** Signs each body (HMAC-SHA256); '' sends it unsigned. */
  secret: string
  events: LiveEventName[]
  isEnabled: boolean
  createdAt: number
  updatedAt: number
}

/** What a save sends. An empty or missing secret keeps the stored one. */
export interface WebhookInput {
  name: string
  url: string
  secret?: string
  events: LiveEventName[]
  isEnabled?: boolean
}

/** One delivery's final outcome, after its retries. */
export interface WebhookDelivery {
  id: number
  webhookId: string
  eventId: string
  event: WebhookEventName
  /** The receiver's last HTTP status; null when none answered. */
  statusCode: number | null
  ok: boolean
  /** Why the last attempt failed (a network error, a timeout). */
  error: string | null
  attempts: number
  /** How long the last attempt took. */
  durationMs: number
  /** ISO time it finished. */
  deliveredAt: string
}

/** A webhook as the API returns it: its secret never leaves the server. */
export type WebhookView = Omit<
  Webhook,
  'secret' | 'createdAt' | 'updatedAt'
> & {
  hasSecret: boolean
  createdAt: string
  updatedAt: string
  lastDelivery: WebhookDelivery | null
}
