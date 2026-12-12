import { toWebhook, WEBHOOK_COLUMNS, type WebhookRow } from './toWebhook'
import type { Webhook } from './types'
import { getRawDatabase } from '../../db'

/** The webhook `id`, or null when there is none. */
export function getWebhook(id: string): Webhook | null {
  const row = getRawDatabase()
    .query<WebhookRow, [string]>(
      `SELECT ${WEBHOOK_COLUMNS} FROM webhooks WHERE id = ?`,
    )
    .get(id)
  return row ? toWebhook(row) : null
}
