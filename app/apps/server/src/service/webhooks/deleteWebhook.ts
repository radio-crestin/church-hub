import { getRawDatabase } from '../../db'

/** Deletes the webhook `id` and its deliveries; false when there was none. */
export function deleteWebhook(id: string): boolean {
  return (
    getRawDatabase().query('DELETE FROM webhooks WHERE id = ?').run(id)
      .changes > 0
  )
}
