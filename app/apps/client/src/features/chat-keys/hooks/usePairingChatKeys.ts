import { useQuery } from '@tanstack/react-query'

import { usePermissions } from '~/provider/permissions-provider'
import { CHAT_KEYS_QUERY_KEY } from '../constants'
import { fetchChatKeyParam } from '../service/fetchChatKeyParam'

/**
 * The chat keys the pairing QR code for `userId` carries (`ck`), fetched
 * again when the PC makes a new generation; null while loading, for a
 * viewer or a paired user who may not chat (the PC decides the latter),
 * or on a server that keeps none.
 */
export function usePairingChatKeys(userId: number): string | null {
  const { hasPermission } = usePermissions()
  const { data } = useQuery({
    queryKey: [...CHAT_KEYS_QUERY_KEY, 'pairing', userId],
    queryFn: () => fetchChatKeyParam(userId),
    enabled: hasPermission('chat.use'),
    retry: false,
  })
  return data ?? null
}
