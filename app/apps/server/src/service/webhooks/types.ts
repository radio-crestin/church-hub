import type { DeliveryFailure } from './deliveryFailure'
import type { LiveEvent, LiveEventName } from '../live-events'

/** What a webhook sends that isn't a live event: Send test. */
export const WEBHOOK_TEST_EVENT = 'webhook.test'

export type WebhookEventName = LiveEventName | typeof WEBHOOK_TEST_EVENT

/** The JSON body of a POST: the LiveEvent exactly, or a test built alike. */
export type WebhookPayload = Omit<LiveEvent, 'event'> & {
  event: WebhookEventName
}

/** A webhook as stored, its URL and secret opened. */
export interface Webhook {
  id: string
  name: string
  /**
   * Where it POSTs. A secret too (sealed at rest): Slack, Discord or Zapier
   * URLs carry their token. '' once forgotten (a restore elsewhere).
   */
  url: string
  /** Signs each body (HMAC-SHA256); '' sends it unsigned. */
  secret: string
  events: LiveEventName[]
  isEnabled: boolean
  createdAt: number
  updatedAt: number
}

/**
 * What a save sends. An empty or missing URL or secret keeps the stored
 * one; a new URL needs the secret entered again.
 */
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
  /** Why the last attempt got no answer, as a category. */
  error: DeliveryFailure | null
  attempts: number
  /** How long the last attempt took. */
  durationMs: number
  /** ISO time it finished. */
  deliveredAt: string
}

/**
 * A webhook as the API returns it: its URL and secret never leave the
 * server; `maskedUrl` shows the scheme and host only.
 */
export type WebhookView = Omit<
  Webhook,
  'url' | 'secret' | 'createdAt' | 'updatedAt'
> & {
  maskedUrl: string | null
  hasUrl: boolean
  hasSecret: boolean
  createdAt: string
  updatedAt: string
  lastDelivery: WebhookDelivery | null
}
