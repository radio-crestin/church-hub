import { randomUUID } from 'node:crypto'

import { getWebhook } from './getWebhook'
import type { Webhook, WebhookInput } from './types'
import { validateWebhookInput } from './validateWebhookInput'
import { getRawDatabase } from '../../db'
import {
  requireSameDestination,
  sealSecret,
  secretPlaces,
} from '../secret-store'

/**
 * Creates a webhook (`stored` null) or changes `stored`; fields left out
 * keep their stored values. An empty secret keeps the stored one, but only
 * for the same URL: a new URL needs it entered again
 * (SecretDestinationChangedError). Throws InvalidWebhookError on a bad field.
 */
export function upsertWebhook(
  input: Partial<WebhookInput>,
  stored: Webhook | null,
): Webhook {
  const fields = validateWebhookInput({ ...stored, ...input })
  const id = stored?.id ?? randomUUID()
  const place = secretPlaces.webhookSecret(id)
  const sentSecret = typeof input.secret === 'string' ? input.secret.trim() : ''
  if (!sentSecret && stored?.secret) {
    requireSameDestination({ ...stored }, { ...fields }, place.destination)
  }
  const secret = sentSecret || stored?.secret || ''

  getRawDatabase()
    .query(
      `INSERT INTO webhooks (id, name, url, secret, events, is_enabled)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name,
         url = excluded.url, secret = excluded.secret,
         events = excluded.events, is_enabled = excluded.is_enabled,
         updated_at = unixepoch()`,
    )
    .run(
      id,
      fields.name,
      fields.url,
      sealSecret(secret, place),
      JSON.stringify(fields.events),
      fields.isEnabled ? 1 : 0,
    )
  const saved = getWebhook(id)
  if (!saved) throw new Error(`Webhook ${id} was not saved`)
  return saved
}
