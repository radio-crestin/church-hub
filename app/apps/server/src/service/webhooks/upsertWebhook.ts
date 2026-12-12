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
 * keep their stored values, and so does an empty URL or secret. A new URL
 * needs the secret entered again (SecretDestinationChangedError): the old
 * secret never signs for another address. Throws InvalidWebhookError on a
 * bad field.
 */
export function upsertWebhook(
  input: Partial<WebhookInput>,
  stored: Webhook | null,
): Webhook {
  const sentUrl = typeof input.url === 'string' ? input.url.trim() : ''
  // The secret as typed: spaces are part of it. Only nothing keeps it.
  const sentSecret =
    typeof input.secret === 'string' && input.secret.trim() ? input.secret : ''
  const fields = validateWebhookInput({
    ...stored,
    ...input,
    url: sentUrl || stored?.url,
  })
  const id = stored?.id ?? randomUUID()
  const secretPlace = secretPlaces.webhookSecret(id)
  if (sentUrl && !sentSecret && stored?.secret) {
    requireSameDestination(
      { url: stored.url },
      { url: fields.url },
      secretPlace.destination,
    )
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
      sealSecret(fields.url, secretPlaces.webhookUrl(id)),
      sealSecret(secret, secretPlace),
      JSON.stringify(fields.events),
      fields.isEnabled ? 1 : 0,
    )
  const saved = getWebhook(id)
  if (!saved) throw new Error(`Webhook ${id} was not saved`)
  return saved
}
