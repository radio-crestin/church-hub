import type { Permission } from '~/features/users/types'
import type { NotificationKind } from './service/notificationsApi'

/**
 * The permission it takes to act on each kind of notification, as the
 * server's NOTIFICATION_PERMISSION (service/notifications): an account
 * without it gets none of that kind, nor counts it on the bell.
 */
export const NOTIFICATION_PERMISSION: Record<NotificationKind, Permission> = {
  'songs-synced': 'songs.create',
  'songs-pending': 'songs.create',
  'app-update': 'settings.edit',
  backup: 'settings.edit',
}
