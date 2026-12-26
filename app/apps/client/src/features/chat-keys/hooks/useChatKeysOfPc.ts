import { useQuery } from '@tanstack/react-query'

import { usePermissions } from '~/provider/permissions-provider'
import { CHAT_KEYS_QUERY_KEY } from '../constants'
import { canKeepChatKeys } from '../service/canKeepChatKeys'
import { syncChatKeys } from '../service/syncChatKeys'

/**
 * This device's chat keys, kept in step with the PC's for a user who may
 * chat (syncChatKeys): whether it holds the ones the PC writes with now.
 */
export function useChatKeysOfPc(): boolean {
  const { hasPermission } = usePermissions()
  const { data } = useQuery({
    queryKey: CHAT_KEYS_QUERY_KEY,
    queryFn: syncChatKeys,
    enabled: hasPermission('chat.use') && canKeepChatKeys(),
    staleTime: Number.POSITIVE_INFINITY,
  })
  return Boolean(data)
}
