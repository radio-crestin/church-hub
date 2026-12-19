import { useCallback } from 'react'

import { readCloudChat, usesCloudChat } from '~/features/chat-cloud'
import { usePermissions } from '~/provider/permissions-provider'

/**
 * Who this person is in the chat: their read marks' key, and their own
 * messages. With the PC off, by their cloud user id (the log's ids and
 * marks are its own).
 */
export function useChatIdentity() {
  const { userId } = usePermissions()
  const cloudUser = usesCloudChat()
    ? (readCloudChat().target?.userUuid ?? null)
    : undefined
  const isMine = useCallback(
    (message: {
      senderId: number | null
      guest?: boolean
      senderUuid?: string | null
    }) =>
      !message.guest &&
      (cloudUser === undefined
        ? message.senderId === userId
        : cloudUser !== null && message.senderUuid === cloudUser),
    [userId, cloudUser],
  )
  const userKey =
    cloudUser === undefined ? String(userId ?? 'app') : `cloud-${cloudUser}`
  return { userKey, isMine }
}
