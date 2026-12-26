import type { StreamSource } from '../stream-session'

/** The H.264 encoders the camera source may use, hardware first. */
export type VideoEncoder =
  | 'h264_videotoolbox'
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'h264_amf'
  | 'h264_mf'
  | 'h264_vaapi'
  | 'libx264'

export type CameraResolution = '720p' | '1080p'
export type CameraFps = 25 | 30

/** What the camera source captures and how it encodes it. */
export interface CameraSettings {
  /** A device's id from listCaptureDevices; null: the first camera. */
  videoDevice: string | null
  /** null: the first microphone; `none`: silence. */
  audioDevice: string | null
  resolution: CameraResolution
  fps: CameraFps
  videoBitrateKbps: number
  audioBitrateKbps: number
}

/** The Stream source settings (Livestream › Stream source). */
export interface StreamSourceConfig {
  source: StreamSource
  /** The RTMP port OBS streams to (obs-relay). */
  ingestPort: number
  camera: CameraSettings
}

/** A camera or microphone FFmpeg can capture. */
export interface CaptureDevice {
  /** What FFmpeg is given to open it. */
  id: string
  name: string
}

export interface CaptureDevices {
  video: CaptureDevice[]
  audio: CaptureDevice[]
}

/** Why OBS's stream does not come in with OBS → Church Hub. */
export interface ObsProblem {
  kind: 'obs'
  /**
   * `not-started`: OBS streamed here before the livestream was started;
   * `still-on-church-hub`: the same, but the source is not OBS → Church Hub;
   * `wrong-key`: turned away, its address holds no key or an old one;
   * `keeps-dropping`: it connects, but the connection breaks again and again.
   */
  reason: 'not-started' | 'still-on-church-hub' | 'wrong-key' | 'keeps-dropping'
}

/** What keeps a relay or camera stream from running, as the pages say it. */
export type StreamProblem = ObsProblem

/** The running relay or camera stream, for the livestream page. */
export interface StreamEngineStatus {
  running: boolean
  source: StreamSource | null
  /** `copy` for the relay, which never re-encodes. */
  encoder: VideoEncoder | 'copy' | null
  /** Video arrives: OBS is connected (relay), the camera gives frames. */
  receiving: boolean
  /** YouTube gets the stream too; else HLS only. */
  youtube: boolean
  /** Frames per second going out, from FFmpeg's progress. */
  fps: number | null
  /** Times FFmpeg was started again in this stream. */
  restarts: number
  error: string | null
  /** What is wrong now and can be put right; null: nothing known. */
  problem: StreamProblem | null
}
