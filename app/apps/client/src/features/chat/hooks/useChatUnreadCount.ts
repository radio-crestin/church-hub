import { useSyncExternalStore } from 'react'

import { useChatIdentity } from './useChatIdentity'
import { useChatMessages } from './useChatMessages'
import { readChatMark, subscribeChatMark } from '../utils/chatReadMark'
import { countUnread } from '../utils/countUnread'

/** How many messages from others this person hasn't seen yet. */
export function useChatUnreadCount(): number {
  const { data: messages = [] } = useChatMessages()
  const { userKey, isMine } = useChatIdentity()
  const mark = useSyncExternalStore(subscribeChatMark, () =>
    readChatMark(userKey),
  )
  return countUnread(messages, mark, isMine)
}
