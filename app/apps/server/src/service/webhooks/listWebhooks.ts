import { toWebhook, WEBHOOK_COLUMNS, type WebhookRow } from './toWebhook'
import type { Webhook } from './types'
import { getRawDatabase } from '../../db'

/** Every webhook, oldest first. */
export function listWebhooks(): Webhook[] {
  return getRawDatabase()
    .query<WebhookRow, []>(
      `SELECT ${WEBHOOK_COLUMNS} FROM webhooks ORDER BY created_at, rowid`,
    )
    .all()
    .map(toWebhook)
}
