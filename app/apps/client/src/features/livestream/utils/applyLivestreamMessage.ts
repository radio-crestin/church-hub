import type { QueryClient } from '@tanstack/react-query'

import type { ServerMessage } from '~/features/presentation/socket/serverMessages'
import { HLS_STATUS_KEY } from '../hls'
import type { LivestreamStatus, StreamStartProgress } from '../types'

/** The stream Church Hub runs, as the server last pushed it (null: none). */
export const LIVESTREAM_STATUS_KEY = ['livestream', 'live-status'] as const
/** Where starting the stream got to (null: nothing starting). */
export const STREAM_START_PROGRESS_KEY = [
  'livestream',
  'start-progress',
] as const

const OBS_SCENES_KEY = ['livestream', 'obs', 'scenes'] as const
/** How long a finished start stays on screen. */
const COMPLETED_SHOWN_MS = 3000

/**
 * What the server pushes about OBS and the stream, into the query cache:
 * the window's one socket (WebSocketProvider) hands every message here, so
 * nothing about them is polled while it is open.
 */
export function applyLivestreamMessage(
  queryClient: QueryClient,
  message: ServerMessage,
): void {
  switch (message.type) {
    case 'obs_connection_status':
      // The scenes come from OBS while it is connected, from the database
      // while it isn't.
      void queryClient.invalidateQueries({ queryKey: OBS_SCENES_KEY })
      void queryClient.invalidateQueries({
        queryKey: ['livestream', 'obs', 'status'],
      })
      break
    case 'obs_streaming_status':
      // Started or stopped from OBS itself too: the broadcast reads again.
      void queryClient.invalidateQueries({
        queryKey: ['livestream', 'obs', 'status'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['livestream', 'broadcast'],
      })
      break
    case 'obs_current_scene': {
      // In place: MIDI LEDs follow the scene at once, with no refetch.
      const { sceneName } = message.payload as { sceneName: string }
      queryClient.setQueriesData<
        Array<{ obsSceneName: string; isCurrent: boolean }>
      >({ queryKey: OBS_SCENES_KEY }, (old) =>
        old?.map((scene) => ({
          ...scene,
          isCurrent: scene.obsSceneName === sceneName,
        })),
      )
      break
    }
    case 'obs_scenes_changed':
      void queryClient.invalidateQueries({ queryKey: OBS_SCENES_KEY })
      break
    case 'livestream_status':
      queryClient.setQueryData(
        LIVESTREAM_STATUS_KEY,
        message.payload as LivestreamStatus,
      )
      void queryClient.invalidateQueries({
        queryKey: ['livestream', 'broadcast'],
      })
      break
    case 'youtube_auth_status':
      void queryClient.invalidateQueries({
        queryKey: ['livestream', 'youtube', 'auth'],
      })
      break
    case 'hls_status':
      queryClient.setQueryData(HLS_STATUS_KEY, message.payload)
      break
    case 'stream_start_progress':
      applyStreamStartProgress(
        queryClient,
        message.payload as StreamStartProgress,
      )
      break
  }
}

function applyStreamStartProgress(
  queryClient: QueryClient,
  progress: StreamStartProgress,
): void {
  // A start Stop cancelled leaves nothing to show; an error stays until it
  // is dismissed (clearStreamStartProgress).
  queryClient.setQueryData(
    STREAM_START_PROGRESS_KEY,
    progress.step === 'cancelled' ? null : progress,
  )
  if (progress.step !== 'completed') return
  setTimeout(() => {
    if (queryClient.getQueryData(STREAM_START_PROGRESS_KEY) === progress) {
      queryClient.setQueryData(STREAM_START_PROGRESS_KEY, null)
    }
  }, COMPLETED_SHOWN_MS)
}
