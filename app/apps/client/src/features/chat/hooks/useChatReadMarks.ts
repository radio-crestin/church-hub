import { useCallback, useSyncExternalStore } from 'react'

import { useChatIdentity } from './useChatIdentity'
import {
  chatMarksVersion,
  readChatMark,
  subscribeChatMarks,
} from '../utils/chatReadMark'

/** This person's read mark in a room; re-renders when any mark moves. */
export function useChatReadMarks() {
  const { userKey } = useChatIdentity()
  const version = useSyncExternalStore(subscribeChatMarks, chatMarksVersion)
  return useCallback(
    (roomId: number) => readChatMark(userKey, roomId),
    [userKey, version],
  )
}
