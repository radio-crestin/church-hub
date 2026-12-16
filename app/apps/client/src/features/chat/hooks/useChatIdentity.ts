import { useCallback } from 'react'

import { usePermissions } from '~/provider/permissions-provider'

/** Who this person is in the chat: their read marks' key, and their own messages. */
export function useChatIdentity() {
  const { userId } = usePermissions()
  const isMine = useCallback(
    (message: { senderId: number | null; guest?: boolean }) =>
      !message.guest && message.senderId === userId,
    [userId],
  )
  return { userKey: String(userId ?? 'app'), isMine }
}
