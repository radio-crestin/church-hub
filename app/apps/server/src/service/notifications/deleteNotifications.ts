import { NOTIFICATION_RETENTION_MS, type NotificationKind } from './types'
import { getRawDatabase } from '../../db'
import { broadcastNotificationsChanged } from '../../websocket'

export function deleteNotification(id: string): boolean {
  const result = getRawDatabase()
    .query('DELETE FROM notifications WHERE id = ?')
    .run(id)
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

/** Notifications older than the 60 days they are kept. */
export function deleteOldNotifications(now = Date.now()): number {
  const result = getRawDatabase()
    .query('DELETE FROM notifications WHERE created_at < ?')
    .run(now - NOTIFICATION_RETENTION_MS)
  if (result.changes > 0) broadcastNotificationsChanged()
  return result.changes
}

/** Every notification, or all but the song sync's for who can't see songs. */
export function deleteAllNotifications(includeSongs: boolean): number {
  const sql = includeSongs
    ? 'DELETE FROM notifications'
    : "DELETE FROM notifications WHERE kind NOT LIKE 'songs-%'"
  const { changes } = getRawDatabase().query(sql).run()
  if (changes > 0) broadcastNotificationsChanged()
  return changes
}
