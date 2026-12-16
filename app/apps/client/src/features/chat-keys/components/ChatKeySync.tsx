import { useQuery } from '@tanstack/react-query'

import { usePermissions } from '~/provider/permissions-provider'
import { CHAT_KEYS_QUERY_KEY } from '../constants'
import { syncChatKeys } from '../service/syncChatKeys'

/**
 * Keeps this device's chat keys in step with the PC's, for a user who may
 * chat: at every connection (the socket opening asks again) and when the
 * PC makes a new generation (chat_keys_changed). Shows nothing.
 */
export function ChatKeySync() {
  const { hasPermission } = usePermissions()
  useQuery({
    queryKey: CHAT_KEYS_QUERY_KEY,
    queryFn: syncChatKeys,
    enabled: hasPermission('chat.use'),
    staleTime: Number.POSITIVE_INFINITY,
  })
  return null
}
