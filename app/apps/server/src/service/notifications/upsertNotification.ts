import { kindsClause } from './kindsClause'
import type { NotificationInput, NotificationKind } from './types'
import { getRawDatabase } from '../../db'
import { broadcastNotificationsChanged } from '../../websocket'

/**
 * Adds a notification, or updates the details of the one with its id; an
 * existing one keeps its date and stays read once read.
 */
export function upsertNotification({ id, kind, data }: NotificationInput) {
  getRawDatabase()
    .query(
      `INSERT INTO notifications (id, kind, data, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, data = excluded.data`,
    )
    .run(id, kind, JSON.stringify(data), Date.now())
  broadcastNotificationsChanged()
}

/** Marks every notification of the kinds the account may see read. */
export function upsertNotificationsRead(
  kinds: readonly NotificationKind[],
): void {
  if (kinds.length === 0) return
  const clause = kindsClause(kinds)
  getRawDatabase()
    .query(
      `UPDATE notifications SET read_at = ? WHERE read_at IS NULL AND ${clause.sql}`,
    )
    .run(Date.now(), ...clause.values)
  broadcastNotificationsChanged()
}

/**
 * Marks one notification read, when it is of a kind the account may see;
 * one already gone is left alone.
 */
export function upsertNotificationRead(
  id: string,
  kinds: readonly NotificationKind[],
): void {
  if (kinds.length === 0) return
  const clause = kindsClause(kinds)
  getRawDatabase()
    .query(
      `UPDATE notifications SET read_at = ? WHERE id = ? AND read_at IS NULL AND ${clause.sql}`,
    )
    .run(Date.now(), id, ...clause.values)
  broadcastNotificationsChanged()
}
