import { invoke } from '@tauri-apps/api/core'

import { createLogger } from '~/utils/logger'
import type { SystemNotificationState } from './systemNotifications'

const logger = createLogger('chat:appNotificationPermission')

/**
 * The desktop app's permission, from its shell: on macOS the authorization
 * of UNUserNotificationCenter, which the notification plugin never asks for
 * ('unsupported' in a `tauri dev` build); granted on Windows and Linux. Kept
 * here, so a new message checks it at once; read again when the settings
 * open.
 */
let known: SystemNotificationState = 'default'

export function appNotificationPermission(): SystemNotificationState {
  return known
}

async function answer(
  command: 'notification_permission' | 'request_notification_permission',
): Promise<SystemNotificationState> {
  try {
    known = await invoke<SystemNotificationState>(command)
  } catch (error) {
    logger.error(`The shell could not answer ${command}`, error)
    known = 'unsupported'
  }
  return known
}

export const readAppNotificationPermission = () =>
  answer('notification_permission')

/** Asks the user the first time, then gives their answer. */
export const askAppNotificationPermission = () =>
  answer('request_notification_permission')
