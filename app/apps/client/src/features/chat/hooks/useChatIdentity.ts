import { useCallback } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import type { ChatMessage } from '../types'

/** Who this person is in the chat: their read mark's key, and their own messages. */
export function useChatIdentity() {
  const { userId } = usePermissions()
  const isMine = useCallback(
    (message: ChatMessage) => message.senderId === userId,
    [userId],
  )
  return { userKey: String(userId ?? 'app'), isMine }
}
