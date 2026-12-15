import { useQuery } from '@tanstack/react-query'

import { useCanUseChat } from './useCanUseChat'
import { CHAT_ROOMS_QUERY_KEY } from '../constants'
import { fetchChatRooms } from '../service/fetchChatRooms'

/** Asked again now and then, in case a `chat_changed` ping was lost. */
const SAFETY_REFETCH_MS = 30_000

/** Every chat room, oldest first, each with its newest message. */
export function useChatRooms() {
  return useQuery({
    queryKey: CHAT_ROOMS_QUERY_KEY,
    queryFn: fetchChatRooms,
    enabled: useCanUseChat(),
    refetchInterval: SAFETY_REFETCH_MS,
  })
}
