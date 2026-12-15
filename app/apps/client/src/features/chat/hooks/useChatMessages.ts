import { queryOptions, useQuery } from '@tanstack/react-query'

import { queryClient } from '~/provider/QueryClientProvider'
import { useCanUseChat } from './useCanUseChat'
import { CHAT_QUERY_KEY } from '../constants'
import { fetchChatMessages } from '../service/fetchChatMessages'
import type { ChatMessage } from '../types'
import { mergeMessages } from '../utils/mergeMessages'

/** Asked again now and then, in case a `chat_changed` ping was lost. */
const SAFETY_REFETCH_MS = 30_000

/**
 * The chat's messages, oldest first. Each refetch (a `chat_changed` ping,
 * the window's focus) asks only for those after the last one here.
 */
export const chatMessagesQuery = () =>
  queryOptions<ChatMessage[]>({
    queryKey: CHAT_QUERY_KEY,
    queryFn: async () => {
      const known =
        queryClient.getQueryData<ChatMessage[]>(CHAT_QUERY_KEY) ?? []
      const fresh = await fetchChatMessages(known.at(-1)?.id ?? 0)
      return mergeMessages(known, fresh)
    },
  })

export function useChatMessages() {
  return useQuery({
    ...chatMessagesQuery(),
    enabled: useCanUseChat(),
    refetchInterval: SAFETY_REFETCH_MS,
  })
}
