import { queryOptions, useQuery } from '@tanstack/react-query'

import { listCloudChatMessages, usesCloudChat } from '~/features/chat-cloud'
import { queryClient } from '~/provider/QueryClientProvider'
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
export const chatMessagesQuery = (roomId: number) => {
  const queryKey = chatMessagesQueryKey(roomId)
  return queryOptions<ChatMessage[]>({
    queryKey,
    queryFn: async () => {
      if (usesCloudChat()) return listCloudChatMessages(roomId)
      const known = queryClient.getQueryData<ChatMessage[]>(queryKey) ?? []
      const page = await fetchChatMessages(roomId, known.at(-1)?.id ?? 0)
      return mergeMessages(known, page)
    },
  })
}

export function useChatMessages(roomId: number | undefined) {
  return useQuery({
    ...chatMessagesQuery(roomId ?? 0),
    enabled: useCanUseChat() && roomId !== undefined,
    refetchInterval: SAFETY_REFETCH_MS,
  })
}
