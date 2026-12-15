import { isTauri } from '~/config'
import { createLogger } from '~/utils/logger'
import { showBrowserNotification } from './browserNotifications'
import type { SystemNotice } from './systemNotice'

const logger = createLogger('chat:systemNotifications')

/**
 * The system's notifications: in a browser once its user allowed them; in
 * the desktop app through its notification plugin, whose Notification API
 * stands in for the page's. The phone apps have neither: there the app tells
 * of new messages itself while it is open.
 */
export type SystemNotificationState = NotificationPermission | 'unsupported'

export function systemNotificationState(): SystemNotificationState {
  return 'Notification' in window ? Notification.permission : 'unsupported'
}

/** Asks for them: only on the user's own tap. */
export async function askSystemNotifications(): Promise<SystemNotificationState> {
  if (!('Notification' in window)) return 'unsupported'
  return Notification.requestPermission()
}

/** Shows one when allowed; whether it was shown. */
export function showSystemNotification(notice: SystemNotice): boolean {
  if (systemNotificationState() !== 'granted') return false
  if (!isTauri()) {
    showBrowserNotification(notice)
    return true
  }
  import('./appNotifications')
    .then(({ showAppNotification }) => showAppNotification(notice))
    .catch((error) => logger.error('Could not show the notification', error))
  return true
}
