import type { QueryClient } from '@tanstack/react-query'

import { AUTOMATIONS_QUERY_KEY } from '~/features/automations/constants'
import { backendStatusQueryKey } from '~/features/backend-status/hooks/useBackendStatus'
import { cloudBackupQueryKey } from '~/features/backup/cloud/hooks/useCloudBackupQueries'
import { BACKUP_JOB_QUERY_KEY } from '~/features/backup/progress/service/backupJob'
import { CHAT_QUERY_KEY } from '~/features/chat/constants'
import { CLOUD_CONNECTION_KEY } from '~/features/cloud-devices/hooks/useCloudForLinks'
import { NOTIFICATIONS_QUERY_KEY } from '~/features/notifications/service/notificationsApi'
import { movingBackgroundsQuery } from '~/features/slide-templates/moving-backgrounds/hooks/useMovingBackground'
import { songMusicKeys } from '~/features/song-music/service/songMusicKeys'
import { slideHighlightsQueryKey } from '../hooks/useSlideHighlights'

/**
 * What the socket keeps fresh, so it is kept a while (useSongsInfinite) or
 * not polled at all while the socket is open (the highlights, the OBS
 * scenes, the backend's status, the broadcast, the notifications, the backup
 * under way, the chat, the player's song, the Church Hub Cloud sign-in, the moving backgrounds).
 * After the socket was down, a change made in that gap
 * was announced to nobody here: each is read again once. The presentation
 * state needs nothing: the server sends it on open.
 */
const KEPT_FRESH_BY_THE_SOCKET = [
  ['songs'],
  ['song'],
  ['schedules'],
  ['schedule'],
  ['mixing'],
  AUTOMATIONS_QUERY_KEY,
  slideHighlightsQueryKey,
  backendStatusQueryKey,
  NOTIFICATIONS_QUERY_KEY,
  BACKUP_JOB_QUERY_KEY,
  ['livestream', 'obs'],
  ['livestream', 'broadcast'],
  CHAT_QUERY_KEY,
  songMusicKeys.show,
  CLOUD_CONNECTION_KEY,
  cloudBackupQueryKey,
  movingBackgroundsQuery.queryKey,
]

export function refreshAfterSocketGap(queryClient: QueryClient): void {
  for (const queryKey of KEPT_FRESH_BY_THE_SOCKET) {
    void queryClient.invalidateQueries({ queryKey })
  }
}
