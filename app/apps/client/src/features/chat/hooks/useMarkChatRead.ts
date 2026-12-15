import { useEffect } from 'react'

import { useChatIdentity } from './useChatIdentity'
import type { ChatMessage } from '../types'
import { writeChatMark } from '../utils/chatReadMark'
import { showRoom } from '../utils/roomsOnScreen'

/** While a room's conversation is on screen, its newest message counts as read. */
export function useMarkChatRead(roomId: number, messages: ChatMessage[]): void {
  const { userKey } = useChatIdentity()
  const lastId = messages.at(-1)?.id
  useEffect(() => showRoom(roomId), [roomId])
  useEffect(() => {
    if (lastId === undefined) return
    const markRead = () => {
      if (document.visibilityState === 'visible') {
        writeChatMark(userKey, roomId, lastId)
      }
    }
    markRead()
    document.addEventListener('visibilitychange', markRead)
    return () => document.removeEventListener('visibilitychange', markRead)
  }, [userKey, roomId, lastId])
}
