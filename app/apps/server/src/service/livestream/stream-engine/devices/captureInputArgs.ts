import { avfoundationDevice } from './avfoundationDevice'
import { isTestCamera, isTestCameraStalled } from './testCamera'
import type { CameraSettings } from '../types'

const SIZES = { '720p': '1280x720', '1080p': '1920x1080' } as const

/**
 * AVFoundation takes only a rate the camera has, and FFmpeg's own default
 * (29.97) is one no Mac camera lists; 30 is.
 */
export const MAC_FPS = '30'

export interface CaptureInput {
  args: string[]
  video: string
  audio: string
}

/** How the camera is asked for its picture. */
export interface CaptureMode {
  /**
   * At the size and rate picked; else at the camera's own (the output is
   * scaled), for a camera that has not the one asked for.
   */
  deviceMode: boolean
  /**
   * Linux: as MJPEG. FFmpeg takes the first format there, a raw one, for
   * which USB has no room in Full HD: many cameras then give 5 pictures a
   * second. DirectShow and AVFoundation pick the format by the rate asked for.
   */
  compressed?: boolean
}

/** A silent track: YouTube wants sound, and the camera may have none. */
const SILENCE = [
  '-f',
  'lavfi',
  '-i',
  'anullsrc=channel_layout=stereo:sample_rate=48000',
]

/**
 * FFmpeg's inputs for the camera and microphone `camera` picks (or the test
 * pattern in the e2e suite), and the streams to map.
 */
export function captureInputArgs(
  camera: CameraSettings,
  devices: { video: string; audio: string | null },
  { deviceMode, compressed = false }: CaptureMode,
): CaptureInput {
  if (isTestCamera()) {
    // Stalled: an input nothing is ever sent to, which FFmpeg waits on.
    const picture = isTestCameraStalled()
      ? ['-f', 'mpegts', '-i', 'udp://127.0.0.1:0']
      : ['-re', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30']
    return {
      args: [...picture, '-re', '-f', 'lavfi', '-i', 'sine=frequency=440'],
      video: '0:v',
      audio: '1:a',
    }
  }
  const mode = deviceMode
    ? [
        '-framerate',
        String(camera.fps),
        '-video_size',
        SIZES[camera.resolution],
      ]
    : process.platform === 'darwin'
      ? ['-framerate', MAC_FPS]
      : []
  const { video, audio } = devices
  if (process.platform === 'darwin') {
    return {
      args: [
        ...mode,
        ...avfoundationDevice('video', video),
        ...(audio ? avfoundationDevice('audio', audio) : []),
        '-f',
        'avfoundation',
        '-i',
        audio ? 'default:default' : 'default:none',
        ...(audio ? [] : SILENCE),
      ],
      video: '0:v',
      audio: audio ? '0:a' : '1:a',
    }
  }
  if (process.platform === 'win32') {
    const source = audio ? `video=${video}:audio=${audio}` : `video=${video}`
    return {
      args: [
        ...mode,
        '-rtbufsize',
        '256M',
        '-f',
        'dshow',
        '-i',
        source,
        ...(audio ? [] : SILENCE),
      ],
      video: '0:v',
      audio: audio ? '0:a' : '1:a',
    }
  }
  return {
    args: [
      ...mode,
      ...(compressed ? ['-input_format', 'mjpeg'] : []),
      '-f',
      'v4l2',
      '-i',
      video,
      ...(audio ? ['-f', 'pulse', '-i', audio] : SILENCE),
    ],
    video: '0:v',
    audio: '1:a',
  }
}

/** The output's size and rate, whatever the camera gives. */
export function captureFilters(camera: CameraSettings): string[] {
  const [width, height] = SIZES[camera.resolution].split('x')
  return [
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:-1:-1`,
    `fps=${camera.fps}`,
  ]
}
