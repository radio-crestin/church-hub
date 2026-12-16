import { useSyncExternalStore } from 'react'

import {
  readChatNotifySettings,
  subscribeChatNotifySettings,
  writeChatNotifySettings,
} from '../service/chatNotifySettings'

/** This device's message notifications, and changing them. */
export function useChatNotifySettings() {
  const settings = useSyncExternalStore(
    subscribeChatNotifySettings,
    readChatNotifySettings,
  )
  return { settings, change: writeChatNotifySettings }
}
