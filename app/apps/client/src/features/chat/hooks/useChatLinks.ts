import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { chatLinksQueryKey } from '../constants'
import {
  createChatLink,
  fetchChatLinks,
  revokeChatLink,
} from '../service/chatLinks'

/** A room's guest links that stand, and making and revoking one. */
export function useChatLinks(roomId: number) {
  const queryClient = useQueryClient()
  const queryKey = chatLinksQueryKey(roomId)
  const refresh = () => queryClient.invalidateQueries({ queryKey })
  return {
    links: useQuery({ queryKey, queryFn: () => fetchChatLinks(roomId) }),
    create: useMutation({
      mutationFn: () => createChatLink(roomId),
      onSuccess: refresh,
    }),
    revoke: useMutation({ mutationFn: revokeChatLink, onSuccess: refresh }),
  }
}
