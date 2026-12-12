import { toWebhook, WEBHOOK_COLUMNS, type WebhookRow } from './toWebhook'
import type { Webhook } from './types'
import { getRawDatabase } from '../../db'
import type { LiveEventName } from '../live-events'

/** The enabled webhooks with a URL that receive `event`, oldest first. */
export function webhooksFor(event: LiveEventName): Webhook[] {
  return (
    getRawDatabase()
      .query<WebhookRow, [string]>(
        `SELECT ${WEBHOOK_COLUMNS} FROM webhooks
        WHERE is_enabled = 1 AND url != ''
          AND EXISTS (SELECT 1 FROM json_each(webhooks.events) WHERE value = ?)
        ORDER BY created_at, rowid`,
      )
      .all(event)
      .map(toWebhook)
      // A URL this data key can't open (another computer's) reads as none.
      .filter((webhook) => webhook.url)
  )
}
