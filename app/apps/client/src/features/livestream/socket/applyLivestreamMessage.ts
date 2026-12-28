import type { QueryClient } from '@tanstack/react-query'

import { CHURCH_VIDEOS_KEY } from '~/features/church-videos/hooks/useChurchVideos'
import { createLogger } from '~/utils/logger'
import { updateLivestreamSocketState } from './livestreamSocketState'
import type { LivestreamMessage } from './types'
import { HLS_STATUS_KEY, type HlsUploadStatus } from '../hls'

const logger = createLogger('app:livestream:ws')

/** How long a finished start's progress stays up. */
const COMPLETED_PROGRESS_MS = 3000

const LIVESTREAM_MESSAGE_TYPES = new Set<string>([
  'obs_connection_status',
  'obs_streaming_status',
  'obs_current_scene',
  'obs_scenes_changed',
  'livestream_status',
  'youtube_auth_status',
  'stream_start_progress',
  'youtube_video_status',
  'hls_status',
])

export function isLivestreamMessage(message: {
  type: string
}): message is LivestreamMessage {
  return LIVESTREAM_MESSAGE_TYPES.has(message.type)
}

/** Marks the scene current at once, before the scenes load again. */
function markCurrentScene(queryClient: QueryClient, sceneName: string) {
  for (const visibleOnly of [false, true]) {
    queryClient.setQueryData(
      ['livestream', 'obs', 'scenes', visibleOnly],
      (old: { obsSceneName: string; isCurrent: boolean }[] | undefined) =>
        old?.map((scene) => ({
          ...scene,
          isCurrent: scene.obsSceneName === sceneName,
        })),
    )
  }
}

/** A stream message from the app's socket, into the queries and state. */
export function applyLivestreamMessage(
  queryClient: QueryClient,
  data: LivestreamMessage,
): void {
  switch (data.type) {
    case 'obs_connection_status':
      // The scenes come from OBS while it is connected, from the database
      // while it isn't.
      queryClient.invalidateQueries({
        queryKey: ['livestream', 'obs'],
      })
      return
    case 'obs_streaming_status':
      // Started or stopped from OBS itself too: the broadcast reads again.
      queryClient.invalidateQueries({
        queryKey: ['livestream', 'obs', 'status'],
      })
      queryClient.invalidateQueries({ queryKey: ['livestream', 'broadcast'] })
      return
    case 'obs_scenes_changed':
      queryClient.invalidateQueries({
        queryKey: ['livestream', 'obs', 'scenes'],
      })
      return
    case 'obs_current_scene':
      logger.debug(`Received OBS current scene: ${data.payload.sceneName}`)
      // At once, for the MIDI pads' LEDs, then as the server has it.
      markCurrentScene(queryClient, data.payload.sceneName)
      queryClient.invalidateQueries({
        queryKey: ['livestream', 'obs', 'scenes'],
      })
      return
    case 'livestream_status':
      updateLivestreamSocketState({ livestreamStatus: data.payload })
      queryClient.invalidateQueries({ queryKey: ['livestream', 'broadcast'] })
      return
    case 'youtube_video_status':
      updateLivestreamSocketState({ youtubeVideoStatus: data.payload })
      return
    case 'youtube_auth_status':
      logger.info(
        `YouTube auth status: isAuthenticated=${data.payload.isAuthenticated}`,
      )
      queryClient.invalidateQueries({
        queryKey: ['livestream', 'youtube', 'auth'],
      })
      return
    case 'hls_status': {
      const before = queryClient.getQueryData<HlsUploadStatus>(HLS_STATUS_KEY)
      const now = data.payload
      queryClient.setQueryData(HLS_STATUS_KEY, now)
      // A livestream began, ended or got its watch page: a video changed.
      if (before?.state !== now.state || before.watchUrl !== now.watchUrl) {
        void queryClient.invalidateQueries({ queryKey: CHURCH_VIDEOS_KEY })
      }
      return
    }
    case 'stream_start_progress': {
      const progress = data.payload
      logger.debug(`Stream start: ${progress.step} (${progress.progress}%)`)
      // A start Stop cancelled leaves nothing to show; an error stays up
      // until dismissed.
      updateLivestreamSocketState({
        streamStartProgress: progress.step === 'cancelled' ? null : progress,
      })
      if (progress.step === 'completed') {
        setTimeout(
          () => updateLivestreamSocketState({ streamStartProgress: null }),
          COMPLETED_PROGRESS_MS,
        )
      }
    }
  }
}
