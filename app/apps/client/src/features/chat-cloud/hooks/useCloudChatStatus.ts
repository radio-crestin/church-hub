import { useSyncExternalStore } from 'react'

import {
  cloudChatVersion,
  readCloudChat,
  subscribeCloudChat,
} from '../service/cloudChatStore'
import type { CloudChatStatus } from '../types'

/** This device's cloud chat status, read again when it changes. */
export function useCloudChatStatus(): CloudChatStatus {
  useSyncExternalStore(subscribeCloudChat, cloudChatVersion)
  return readCloudChat().status
}
