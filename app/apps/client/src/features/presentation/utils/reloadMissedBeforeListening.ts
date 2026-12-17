import type { QueryClient } from '@tanstack/react-query'

import { CHAT_QUERY_KEY } from '~/features/chat/constants'
import { CHAT_KEYS_QUERY_KEY } from '~/features/chat-keys/constants'
import { reloadQueries } from './reloadQueries'
import { screensQueryKey } from '../hooks/useScreens'

/**
 * Loaded over HTTP before the socket listened (or while it was down), and
 * kept fresh only by its pings: a screen config saved or a message sent in
 * that gap was broadcast to nobody here. The chat keys are fetched again at
 * every connection: that is how a paired device gets them.
 */
const ANNOUNCED_ONLY_BY_THE_SOCKET = [
  screensQueryKey,
  CHAT_QUERY_KEY,
  CHAT_KEYS_QUERY_KEY,
]

/** Reloads them once the socket listens, even mid-way through a first load. */
export function reloadMissedBeforeListening(queryClient: QueryClient): void {
  for (const queryKey of ANNOUNCED_ONLY_BY_THE_SOCKET) {
    void reloadQueries(queryClient, queryKey)
  }
}
