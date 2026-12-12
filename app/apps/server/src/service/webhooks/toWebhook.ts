import type { Webhook } from './types'
import type { LiveEventName } from '../live-events'
import { openSecret, secretPlaces } from '../secret-store'

export interface WebhookRow {
  id: string
  name: string
  url: string
  secret: string
  events: string
  is_enabled: number
  created_at: number
  updated_at: number
}

/** The columns a WebhookRow reads. */
export const WEBHOOK_COLUMNS =
  'id, name, url, secret, events, is_enabled, created_at, updated_at'

/** A stored row as a Webhook, its URL and secret opened. */
export function toWebhook(row: WebhookRow): Webhook {
  return {
    id: row.id,
    name: row.name,
    // Unopenable (another computer's): set up again, like a missing one.
    url: openSecret(row.url, secretPlaces.webhookUrl(row.id)) ?? '',
    secret: openSecret(row.secret, secretPlaces.webhookSecret(row.id)) ?? '',
    events: JSON.parse(row.events) as LiveEventName[],
    isEnabled: row.is_enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
