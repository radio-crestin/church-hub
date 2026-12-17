import { kindsClause } from './kindsClause'
import { NOTIFICATION_RETENTION_MS, type NotificationKind } from './types'
import { getRawDatabase } from '../../db'

/** One notification, when it is of a kind the account may see. */
export function deleteNotification(
  id: string,
  kinds: readonly NotificationKind[],
): boolean {
  if (kinds.length === 0) return false
  const clause = kindsClause(kinds)
  const result = getRawDatabase()
    .query(`DELETE FROM notifications WHERE id = ? AND ${clause.sql}`)
    .run(id, ...clause.values)
  return result.changes > 0
}

/** Every notification of a kind, but the one with `keepId`. */
export function deleteNotificationsOfKind(
  kind: NotificationKind,
  keepId = '',
): void {
  getRawDatabase()
    .query('DELETE FROM notifications WHERE kind = ? AND id != ?')
    .run(kind, keepId)
}

/** Notifications older than the 60 days they are kept. */
export function deleteOldNotifications(now = Date.now()): number {
  const result = getRawDatabase()
    .query('DELETE FROM notifications WHERE created_at < ?')
    .run(now - NOTIFICATION_RETENTION_MS)
  return result.changes
}

/** Every notification of the kinds the account may see. */
export function deleteAllNotifications(
  kinds: readonly NotificationKind[],
): number {
  if (kinds.length === 0) return 0
  const clause = kindsClause(kinds)
  return getRawDatabase()
    .query(`DELETE FROM notifications WHERE ${clause.sql}`)
    .run(...clause.values).changes
}
