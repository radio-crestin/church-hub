import { kindsClause } from './kindsClause'
import { NOTIFICATION_RETENTION_MS, type NotificationKind } from './types'
import { getRawDatabase } from '../../db'
import { broadcastNotificationsChanged } from '../../websocket'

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
  if (result.changes > 0) broadcastNotificationsChanged()
  return result.changes > 0
}

/** Every notification of a kind, but the one with `keepId`. */
export function deleteNotificationsOfKind(
  kind: NotificationKind,
  keepId = '',
): void {
  const { changes } = getRawDatabase()
    .query('DELETE FROM notifications WHERE kind = ? AND id != ?')
    .run(kind, keepId)
  if (changes > 0) broadcastNotificationsChanged()
}

/** Every notification whose id starts with `prefix`. */
export function deleteNotificationsWithPrefix(prefix: string): void {
  const { changes } = getRawDatabase()
    .query('DELETE FROM notifications WHERE substr(id, 1, ?) = ?')
    .run(prefix.length, prefix)
  if (changes > 0) broadcastNotificationsChanged()
}

/** Notifications older than the 60 days they are kept. */
export function deleteOldNotifications(now = Date.now()): number {
  const result = getRawDatabase()
    .query('DELETE FROM notifications WHERE created_at < ?')
    .run(now - NOTIFICATION_RETENTION_MS)
  if (result.changes > 0) broadcastNotificationsChanged()
  return result.changes
}

/** Every notification of the kinds the account may see. */
export function deleteAllNotifications(
  kinds: readonly NotificationKind[],
): number {
  if (kinds.length === 0) return 0
  const clause = kindsClause(kinds)
  const { changes } = getRawDatabase()
    .query(`DELETE FROM notifications WHERE ${clause.sql}`)
    .run(...clause.values)
  if (changes > 0) broadcastNotificationsChanged()
  return changes
}
