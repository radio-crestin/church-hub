import { useQuery, useQueryClient } from '@tanstack/react-query'

import { useCanUseChat } from './useCanUseChat'
import { chatMessagesQueryKey } from '../constants'
import { fetchChatMessages } from '../service/fetchChatMessages'
import type { ChatMessage } from '../types'
import { mergeMessages } from '../utils/mergeMessages'

/** Asked again now and then, in case a `chat_changed` ping was lost. */
const SAFETY_REFETCH_MS = 30_000

/**
 * A room's messages, oldest first. Each refetch (a `chat_changed` ping, the
 * window's focus) asks only for those after the last one here.
 */
export function useChatMessages(roomId: number | undefined) {
  const queryClient = useQueryClient()
  const canUseChat = useCanUseChat()
  const queryKey = chatMessagesQueryKey(roomId ?? 0)
  return useQuery<ChatMessage[]>({
    queryKey,
    queryFn: async () => {
      const known = queryClient.getQueryData<ChatMessage[]>(queryKey) ?? []
      const page = await fetchChatMessages(roomId ?? 0, known.at(-1)?.id ?? 0)
      return mergeMessages(known, page)
    },
    enabled: canUseChat && roomId !== undefined,
    refetchInterval: SAFETY_REFETCH_MS,
  })
}
