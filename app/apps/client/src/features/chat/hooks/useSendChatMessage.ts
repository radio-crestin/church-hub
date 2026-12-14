import { useMutation, useQueryClient } from '@tanstack/react-query'

import { CHAT_QUERY_KEY } from '../constants'
import { sendChatMessage } from '../service/sendChatMessage'
import type { ChatMessage } from '../types'
import { mergeMessages } from '../utils/mergeMessages'

/** Sends a message; it shows at once, without waiting for the ping. */
export function useSendChatMessage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: sendChatMessage,
    onSuccess: (message) =>
      queryClient.setQueryData<ChatMessage[]>(CHAT_QUERY_KEY, (known = []) =>
        mergeMessages(known, [message]),
      ),
  })
}
