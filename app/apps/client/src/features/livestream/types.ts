import type { ContentType } from './constants/content-types'

export type { ContentType }

export interface OBSConnectionStatus {
  connected: boolean
  host: string
  port: number
  error?: string
  updatedAt: number
}

export interface OBSStreamingStatus {
  isStreaming: boolean
  isRecording: boolean
  updatedAt: number
}

/** What is missing before Church Hub and OBS can talk (POST obs/connect); asked again, it goes on by itself. */
export type ObsNeeds = 'close_obs' | 'open_obs' | 'find_obs' | 'wait'

export interface OBSStatus extends OBSConnectionStatus, OBSStreamingStatus {}

export interface OBSScene {
  id?: number
  obsSceneName: string
  displayName: string
  isVisible: boolean
  sortOrder: number
  shortcuts: string[]
  contentTypes: ContentType[]
  isCurrent: boolean
  isCustom?: boolean
}

export interface SceneAutomationState {
  isEnabled: boolean
  previousSceneName: string | null
  currentAutoScene: string | null
  /** 'scene': a program scene item, which picks its own OBS scene. */
  lastContentType: ContentType | 'scene' | null
}

export interface SceneShortcut {
  shortcut: string
  sceneName: string
}

export interface OBSConfig {
  id?: number
  host: string
  port: number
  /** Only to users who may change the settings. */
  password?: string
  /** Sent instead of `password` to everyone else. */
  passwordSet?: boolean
  autoConnect: boolean
}

export interface YouTubeAuthStatus {
  isAuthenticated: boolean
  channelId?: string
  channelName?: string
  expiresAt?: number
  requiresReauth?: boolean
  error?: string
}

export interface YouTubeConfig {
  id?: number
  titleTemplate: string
  description: string
  privacyStatus: 'public' | 'unlisted' | 'private'
  streamKeyId?: string
  playlistId?: string
  startSceneName?: string | null
  stopSceneName?: string | null
  selectedBroadcastId?: string
  broadcastMode: 'create' | 'reuse'
  categoryId?: string
  tags: string[]
  madeForKids: boolean
  latencyPreference: LatencyPreference
  enableDvr: boolean
  enableAutoStart: boolean
  enableAutoStop: boolean
  thumbnailUrl?: string
  /** Shown during the stream, added to the description with their full text. */
  descriptionVerses: boolean
  descriptionSongs: boolean
  /** Shown during the stream, each a chapter in the video's timeline. */
  timelineVerses: boolean
  timelineSongs: boolean
}

export type LatencyPreference = 'normal' | 'low' | 'ultraLow'

export interface UpcomingBroadcast {
  broadcastId: string
  title: string
  scheduledStartTime: string
  privacyStatus: 'public' | 'unlisted' | 'private'
  url: string
}

export interface PastBroadcast {
  broadcastId: string
  title: string
  description: string
  privacyStatus: 'public' | 'unlisted' | 'private'
  completedAt: string
  boundStreamId?: string
}

export interface StreamKey {
  id: string
  name: string
}

export interface YouTubePlaylist {
  id: string
  title: string
  description: string
  itemCount: number
  thumbnailUrl?: string
}

export interface BroadcastInfo {
  broadcastId: string
  title: string
  url: string
  status: 'scheduled' | 'live' | 'ended' | 'deleted'
  scheduledStartTime: string
  actualStartTime?: string
  endTime?: string
}

/**
 * How the livestream's video does on YouTube, by YouTube's own word (the
 * server's service/livestream/youtube/video-state/types.ts says each).
 */
export type YouTubeVideoState =
  | 'waiting'
  | 'needs-go-live'
  | 'live'
  | 'no-signal'
  | 'ended'
  | 'unknown'

export interface YouTubeVideoStatus {
  broadcastId: string
  state: YouTubeVideoState
  /** Viewers can watch it, or could: its link is ready, whatever came since. */
  watchable: boolean
}

export interface LivestreamStatus {
  isLive: boolean
  broadcastId: string | null
  broadcastUrl: string | null
  title: string | null
  startedAt: number | null
  updatedAt: number
}

export interface StartStreamResponse {
  success: boolean
  broadcast: BroadcastInfo
}

export type StreamStartStep =
  | 'creating_broadcast'
  | 'waiting_for_ready'
  | 'delay_before_stream'
  | 'starting_engine'
  | 'starting_obs'
  | 'completed'
  | 'cancelled'
  | 'error'

export interface StreamStartProgress {
  step: StreamStartStep
  progress: number
  /** While waiting for YouTube: the seconds before the video starts. */
  secondsLeft?: number
  broadcastId?: string
  error?: string
  /** A refused start: OBS sends somewhere the source does not. */
  errorCode?: 'obs-not-on-church-hub' | 'obs-still-on-church-hub'
  /** A failed start: what is wrong with the camera or the microphone. */
  problem?: CaptureProblem
  updatedAt: number
}

export interface VideoCategory {
  id: string
  title: string
}

/** Where the livestream's video comes from (Livestream › Stream source). */
export type StreamSource = 'obs-direct' | 'obs-relay' | 'camera'

export interface CameraSettings {
  videoDevice: string | null
  /** Its name when it was picked, for when it is unplugged. */
  videoDeviceName: string | null
  /** null: the first microphone; `none`: silence. */
  audioDevice: string | null
  audioDeviceName: string | null
  resolution: '720p' | '1080p'
  fps: 25 | 30
  videoBitrateKbps: number
  audioBitrateKbps: number
}

export interface StreamSourceConfig {
  source: StreamSource
  ingestPort: number
  camera: CameraSettings
  /** What OBS is given; the key only for who may change the settings. */
  /**
   * OBS → Church Hub: the SRT URLs OBS streams to, their passphrase (the
   * key) only for who may change the settings; null for the other sources.
   */
  ingest: { local: string; lan: string | null } | null
}

export type StreamSourceConfigUpdate = Partial<
  Pick<StreamSourceConfig, 'source' | 'ingestPort'> & {
    camera: Partial<CameraSettings>
  }
>

export interface CaptureDevice {
  id: string
  name: string
}

export interface CaptureDevices {
  video: CaptureDevice[]
  audio: CaptureDevice[]
}

export type VideoEncoderName =
  | 'h264_videotoolbox'
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'h264_amf'
  | 'h264_mf'
  | 'h264_vaapi'
  | 'libx264'

export interface ObsRelaySetup {
  connected: boolean
  obsVersion: string | null
  /** OBS is older than 28: it cannot stream to Church Hub. */
  obsTooOld: boolean
  /** OBS streams to Church Hub's ingest now: address, port and key. */
  usesChurchHub: boolean
  /** OBS streams to a Church Hub ingest, even an outdated one. */
  pointsToChurchHub: boolean
  canRestore: boolean
}

/** Why OBS's stream does not come in with OBS → Church Hub. */
export interface ObsProblem {
  kind: 'obs'
  /** `wrong-key`: OBS was turned away; `keeps-dropping`: it connects, but the connection breaks. */
  reason: 'not-started' | 'still-on-church-hub' | 'wrong-key' | 'keeps-dropping'
}

/** Why a camera or a microphone gives no picture or sound. */
export interface CaptureProblem {
  kind: 'capture'
  device: 'camera' | 'microphone'
  reason: 'busy' | 'missing' | 'denied' | 'silent' | 'failed' | 'none'
  name: string | null
  usedBy: 'OBS' | null
}

export type StreamProblem = ObsProblem | CaptureProblem

export interface StreamEngineStatus {
  running: boolean
  source: StreamSource | null
  encoder: VideoEncoderName | 'copy' | null
  receiving: boolean
  youtube: boolean
  fps: number | null
  restarts: number
  /** FFmpeg's own words: never shown, `problem` is. */
  error: string | null
  problem: StreamProblem | null
  configuredSource: StreamSource
}
