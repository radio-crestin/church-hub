import { useMutation, useQueryClient } from '@tanstack/react-query'

import { chatMessagesQueryKey } from '../constants'
import { sendChatMessage } from '../service/sendChatMessage'
import type { ChatMessage } from '../types'
import { mergeMessages } from '../utils/mergeMessages'

/** Sends a message to a room; it shows at once, without waiting for the ping. */
export function useSendChatMessage(roomId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (text: string) => sendChatMessage(roomId, text),
    onSuccess: (message) =>
      queryClient.setQueryData<ChatMessage[]>(
        chatMessagesQueryKey(roomId),
        (known = []) =>
          mergeMessages(known, {
            data: [message],
            oldestId: known[0]?.id ?? message.id,
          }),
      ),
  })
}
