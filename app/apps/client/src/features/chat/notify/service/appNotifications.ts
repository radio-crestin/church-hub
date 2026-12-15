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

/** What a click on a room's newest notice does. */
const openers = new Map<number, () => void>()
let listening: Promise<unknown> | undefined

/** The plugin reports a click only on notices shown once a listener exists. */
function listenForClicks(): Promise<unknown> {
  listening ??= onAction(({ actionId, notification }) => {
    const open = notification && openers.get(notification.id)
    if (actionId !== 'tap' || !open) return
    openers.delete(notification.id)
    void bringAppForward().then(open)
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
 * Through the desktop app's notification plugin (its main window only); a
 * click brings the app forward at the notice's room.
 */
export async function showAppNotification(notice: SystemNotice): Promise<void> {
  openers.set(notice.roomId, notice.onClick)
  await listenForClicks()
  sendNotification({
    id: notice.roomId,
    title: notice.title,
    body: notice.body,
    sound: notice.silent ? undefined : MESSAGE_SOUND[getCurrentPlatform()],
  })
}
