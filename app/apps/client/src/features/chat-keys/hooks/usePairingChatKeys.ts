import { useQuery } from '@tanstack/react-query'

import { usePermissions } from '~/provider/permissions-provider'
import { CHAT_KEYS_QUERY_KEY } from '../constants'
import { fetchChatKeyParam } from '../service/fetchChatKeyParam'

/**
 * The chat keys a pairing QR code carries (`ck`), fetched again when the PC
 * makes a new generation; null while loading, or for a user who may not
 * chat, or on a server that keeps none.
 */
export function usePairingChatKeys(): string | null {
  const { hasPermission } = usePermissions()
  const { data } = useQuery({
    queryKey: [...CHAT_KEYS_QUERY_KEY, 'pairing'],
    queryFn: fetchChatKeyParam,
    enabled: hasPermission('chat.use'),
    retry: false,
  })
  return data ?? null
}
