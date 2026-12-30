import type { QueryClient } from '@tanstack/react-query'

import { AUTOMATIONS_QUERY_KEY } from '~/features/automations/constants'
import { cloudBackupQueryKey } from '~/features/backup/cloud/hooks/useCloudBackupQueries'
import { CHAT_QUERY_KEY } from '~/features/chat/constants'
import { CHAT_KEYS_QUERY_KEY } from '~/features/chat-keys/constants'
import { CLOUD_CONNECTION_KEY } from '~/features/cloud-devices/hooks/useCloudForLinks'
import { reloadQueries } from './reloadQueries'
import { screensQueryKey } from '../hooks/useScreens'

/**
 * Loaded over HTTP before the socket listened (or while it was down), and
 * kept fresh only by its pings: a screen config saved, a message sent, an
 * automation switched or a Church Hub Cloud sign-in in that gap was broadcast
 * to nobody here. The chat keys are fetched again at every connection: that
 * is how a paired device gets them.
 */
const ANNOUNCED_ONLY_BY_THE_SOCKET = [
  screensQueryKey,
  AUTOMATIONS_QUERY_KEY,
  CHAT_QUERY_KEY,
  CHAT_KEYS_QUERY_KEY,
  CLOUD_CONNECTION_KEY,
  cloudBackupQueryKey,
]

/** Reloads them once the socket listens, even mid-way through a first load. */
export function reloadMissedBeforeListening(queryClient: QueryClient): void {
  for (const queryKey of ANNOUNCED_ONLY_BY_THE_SOCKET) {
    void reloadQueries(queryClient, queryKey)
  }
}
