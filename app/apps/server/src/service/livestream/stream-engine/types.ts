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
  /** Its name when it was picked, to say which one is unplugged. */
  videoDeviceName: string | null
  /** null: the first microphone; `none`: silence. */
  audioDevice: string | null
  audioDeviceName: string | null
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

/** Why a camera or a microphone gives no picture or sound. */
export interface CaptureProblem {
  kind: 'capture'
  device: 'camera' | 'microphone'
  /** `none`: the computer has none; `silent`: it opens and sends nothing. */
  reason: 'busy' | 'missing' | 'denied' | 'silent' | 'failed' | 'none'
  /** null: not known (picked before names were kept, unplugged since). */
  name: string | null
  /** The program that has it, when Church Hub can tell. */
  usedBy: 'OBS' | null
}

/** What keeps a relay or camera stream from running, as the pages say it. */
export type StreamProblem = ObsProblem | CaptureProblem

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
  /** FFmpeg's own words, for a developer: the pages say `problem`. */
  error: string | null
  /** What is wrong with OBS's stream now, or why the camera's stopped; null: nothing known. */
  problem: StreamProblem | null
}
