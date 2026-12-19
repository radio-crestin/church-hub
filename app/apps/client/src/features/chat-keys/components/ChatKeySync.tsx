import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { ChatKeysConfirm } from './ChatKeysConfirm'
import { CHAT_KEYS_QUERY_KEY } from '../constants'
import { canKeepChatKeys } from '../service/canKeepChatKeys'
import { forgetPcWindowChatKeys } from '../service/forgetPcWindowChatKeys'
import { syncChatKeys } from '../service/syncChatKeys'

/**
 * Keeps this device's chat keys in step with the PC's, for a user who may
 * chat: at every connection (the socket opening asks again) and when the
 * PC makes a new generation (chat_keys_changed). A page
 * without WebCrypto (plain http on the church Wi-Fi) keeps none, and the
 * PC's own window none either: it drops any copy an older version kept.
 * A PC holding none of this device's keys waits for the user (ChatKeysConfirm).
 */
export function ChatKeySync() {
  const { hasPermission } = usePermissions()
  useEffect(forgetPcWindowChatKeys, [])
  useQuery({
    queryKey: CHAT_KEYS_QUERY_KEY,
    queryFn: syncChatKeys,
    enabled: hasPermission('chat.use') && canKeepChatKeys(),
    staleTime: Number.POSITIVE_INFINITY,
  })
  return <ChatKeysConfirm />
}
