import type { HlsUploadStatus } from '../hls'
import type {
  LivestreamStatus,
  OBSConnectionStatus,
  OBSStreamingStatus,
  StreamStartProgress,
  YouTubeVideoStatus,
} from '../types'

/** What the server's socket says about OBS, YouTube and the stream. */
export type LivestreamMessage =
  | { type: 'obs_connection_status'; payload: OBSConnectionStatus }
  | { type: 'obs_streaming_status'; payload: OBSStreamingStatus }
  | {
      type: 'obs_current_scene'
      payload: { sceneName: string; updatedAt: number }
    }
  | { type: 'obs_scenes_changed'; payload: { updatedAt: number } }
  | { type: 'livestream_status'; payload: LivestreamStatus }
  | {
      type: 'youtube_auth_status'
      payload: {
        isAuthenticated: boolean
        channelId?: string
        channelName?: string
        expiresAt?: number
        requiresReauth?: boolean
        error?: string
        updatedAt: number
      }
    }
  | { type: 'stream_start_progress'; payload: StreamStartProgress }
  | { type: 'youtube_video_status'; payload: YouTubeVideoStatus }
  | { type: 'hls_status'; payload: HlsUploadStatus }

/** What the stream's socket messages leave for the page to show. */
export interface LivestreamSocketState {
  livestreamStatus: LivestreamStatus | null
  streamStartProgress: StreamStartProgress | null
  /** The last livestream's; its `broadcastId` says which one it is about. */
  youtubeVideoStatus: YouTubeVideoStatus | null
}
