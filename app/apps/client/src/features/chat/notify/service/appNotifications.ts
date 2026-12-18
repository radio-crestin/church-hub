import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { onAction, sendNotification } from '@tauri-apps/plugin-notification'

import {
  getCurrentPlatform,
  type Platform,
} from '~/features/presentation/utils/platform'
import { createLogger } from '~/utils/logger'
import type { SystemNotice } from './systemNotice'

const logger = createLogger('chat:appNotifications')

/** Each OS's own short message sound: the plugin plays none unless named. */
const MESSAGE_SOUND: Record<Platform, string | undefined> = {
  macos: 'Ping',
  windows: 'IM',
  linux: 'message-new-instant',
  unknown: undefined,
}

/**
 * macOS sends its own, through UNUserNotificationCenter (the shell's
 * `show_notification`); Windows and Linux through the notification plugin.
 */
const isMac = getCurrentPlatform() === 'macos'

/** What a click on a room's newest notice does. */
const openers = new Map<number, () => void>()
let listening: Promise<unknown> | undefined

function opened(id: number) {
  const open = openers.get(id)
  if (!open) return
  openers.delete(id)
  void bringAppForward().then(open)
}

/** The plugin reports a click only on notices shown once a listener exists. */
function listenForClicks(): Promise<unknown> {
  listening ??= isMac
    ? listen<number>('notification-clicked', ({ payload }) => opened(payload))
    : onAction(({ actionId, notification }) => {
        if (actionId === 'tap' && notification) opened(notification.id)
      })
  return listening
}

async function bringAppForward(): Promise<void> {
  const appWindow = getCurrentWindow()
  try {
    await appWindow.unminimize()
    await appWindow.show()
    await appWindow.setFocus()
  } catch (error) {
    logger.error('Could not bring the app forward', error)
  }
}

/**
 * Through the desktop app's shell (its main window only); a click brings the
 * app forward at the notice's room.
 */
export async function showAppNotification(notice: SystemNotice): Promise<void> {
  openers.set(notice.roomId, notice.onClick)
  await listenForClicks()
  const shown = {
    id: notice.roomId,
    title: notice.title,
    body: notice.body,
    sound: notice.silent ? undefined : MESSAGE_SOUND[getCurrentPlatform()],
  }
  if (isMac) await invoke('show_notification', shown)
  else sendNotification(shown)
}
