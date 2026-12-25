import type { NotificationKind } from './types'
import type { Permission } from '../users'

/**
 * The permission it takes to act on each kind of notification. An account
 * without it never gets that kind: not listed, not counted, not read or
 * removed by it. The client hides the same kinds by the same map.
 *
 * - songs-synced, songs-pending: the song sync, which only who may add
 *   songs runs (Sync now, Review songs: POST /api/song-sources/updates/*).
 * - backup: Settings › Backup, for who may back up.
 * - app-update: Settings › Updates, for who may change the settings.
 */
export const NOTIFICATION_PERMISSION: Record<NotificationKind, Permission> = {
  'songs-synced': 'songs.create',
  'songs-pending': 'songs.create',
  'app-update': 'settings.edit',
  backup: 'settings.edit',
}
