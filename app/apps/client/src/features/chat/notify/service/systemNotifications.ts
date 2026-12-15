import { showBrowserNotification } from './browserNotifications'
import type { SystemNotice } from './systemNotice'

/**
 * The system's notifications, through the page's Notification API: in a
 * browser once its user allowed them; elsewhere the app tells of new
 * messages itself while it is open.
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
  showBrowserNotification(notice)
  return true
}
