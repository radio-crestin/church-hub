import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'

import { generateBroadcastMessage } from '../service'

/** Where the link goes in the message the server fills in. */
const LINK = '{link}'

/** The church's message for today, its link still a place: read anew with each link. */
export const broadcastMessageQuery = (url: string | null) =>
  queryOptions({
    queryKey: ['livestream', 'message', url],
    queryFn: () => generateBroadcastMessage(LINK),
  })

/**
 * The message that shares a livestream, in the pieces between its links: the
 * link goes between each two of them.
 */
export function useBroadcastMessage(url: string | null): string[] {
  const queryClient = useQueryClient()
  const { data: text } = useQuery({
    ...broadcastMessageQuery(url),
    // The words stay while they are read again for a new link.
    placeholderData: () =>
      queryClient.getQueryData(broadcastMessageQuery(null).queryKey),
  })
  return (text ?? LINK).split(LINK)
}
