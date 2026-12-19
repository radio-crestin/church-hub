import { isMobile, isTauri } from '~/config'
import { createLogger } from '~/utils/logger'
import {
  appNotificationPermission,
  askAppNotificationPermission,
  readAppNotificationPermission,
} from './appNotificationPermission'
import { showBrowserNotification } from './browserNotifications'
import type { SystemNotice } from './systemNotice'

const logger = createLogger('chat:systemNotifications')

/**
 * The system's notifications: in a browser once its user allowed them; in
 * the desktop app through its shell (appNotifications), once the shell says
 * so (appNotificationPermission). The phone apps have neither: there the app
 * tells of new messages itself while it is open.
 */
export type SystemNotificationState = NotificationPermission | 'unsupported'

const isDesktopApp = isTauri() && !isMobile()

if (isDesktopApp) void readAppNotificationPermission()

export function systemNotificationState(): SystemNotificationState {
  if (isDesktopApp) return appNotificationPermission()
  return 'Notification' in window ? Notification.permission : 'unsupported'
}

/** The state as it is now: the desktop app's shell asked again. */
export async function readSystemNotificationState(): Promise<SystemNotificationState> {
  if (isDesktopApp) return readAppNotificationPermission()
  return systemNotificationState()
}

/** Asks for them: only on the user's own tap. */
export async function askSystemNotifications(): Promise<SystemNotificationState> {
  if (isDesktopApp) return askAppNotificationPermission()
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
