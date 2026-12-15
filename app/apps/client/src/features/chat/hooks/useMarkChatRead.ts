import { useEffect } from 'react'

import { useChatIdentity } from './useChatIdentity'
import type { ChatMessage } from '../types'
import { writeChatMark } from '../utils/chatReadMark'

/** While the conversation is on screen, its newest message counts as read. */
export function useMarkChatRead(messages: ChatMessage[]): void {
  const { userKey } = useChatIdentity()
  const lastId = messages.at(-1)?.id
  useEffect(() => {
    if (lastId === undefined) return
    const markRead = () => {
      if (document.visibilityState === 'visible') writeChatMark(userKey, lastId)
    }
    markRead()
    document.addEventListener('visibilitychange', markRead)
    return () => document.removeEventListener('visibilitychange', markRead)
  }, [userKey, lastId])
}
