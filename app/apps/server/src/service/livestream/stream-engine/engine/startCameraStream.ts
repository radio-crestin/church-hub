import { FFMPEG_BASE_ARGS } from './ffmpegBaseArgs'
import { StreamStartError } from './StreamStartError'
import { endProblemSearch, startStreamEngine } from './streamEngine'
import { createLogger } from '../../../../utils/logger'
import { relayBroadcastArgs } from '../../../mixing/broadcast/output/relayBroadcastArgs'
import { findCaptureProblem } from '../capture-problem/findCaptureProblem'
import {
  type CaptureMode,
  captureFilters,
  captureInputArgs,
} from '../devices/captureInputArgs'
import { listCaptureDevices } from '../devices/listCaptureDevices'
import { isTestCamera } from '../devices/testCamera'
import { pickVideoEncoder } from '../encoders/pickVideoEncoder'
import { videoEncoderArgs } from '../encoders/videoEncoderArgs'
import { teeOutputArgs } from '../outputs/teeOutputArgs'
import type { CameraSettings, VideoEncoder } from '../types'

const logger = createLogger('stream-engine')

/** The camera and microphone to open: the ones picked, else the first. */
async function chosenDevices(camera: CameraSettings) {
  const devices = await listCaptureDevices()
  const video = camera.videoDevice ?? devices.video[0]?.id
  if (!video) throw new Error('No camera found on this computer')
  const audio =
    camera.audioDevice === 'none'
      ? null
      : (camera.audioDevice ?? devices.audio[0]?.id ?? null)
  return { video, audio }
}

interface Attempt extends CaptureMode {
  encoder: VideoEncoder
}

/**
 * What to try, in order: the camera at the size and rate asked for (on Linux
 * compressed first, see CaptureMode), then at its own (the picture scaled),
 * then on the processor (a GPU encoder busy elsewhere, as OBS's). The test
 * camera has only the first.
 */
function attemptsFor(encoder: VideoEncoder): Attempt[] {
  if (isTestCamera()) return [{ deviceMode: true, encoder }]
  return [
    ...(process.platform === 'linux'
      ? [{ deviceMode: true, compressed: true, encoder }]
      : []),
    { deviceMode: true, encoder },
    { deviceMode: false, encoder },
    ...(encoder === 'libx264'
      ? []
      : [{ deviceMode: false, encoder: 'libx264' as const }]),
  ]
}

function cameraArgs(
  camera: CameraSettings,
  devices: { video: string; audio: string | null },
  youtubeUrl: string | null,
  { encoder, ...mode }: Attempt,
) {
  return (append: boolean) => {
    const input = captureInputArgs(camera, devices, mode)
    const inputs = input.args.filter((arg) => arg === '-i').length
    const broadcast = relayBroadcastArgs(inputs)
    const video = videoEncoderArgs(encoder, {
      bitrateKbps: camera.videoBitrateKbps,
      fps: camera.fps,
      filters: captureFilters(camera),
    })
    return [
      ...FFMPEG_BASE_ARGS,
      ...video.global,
      ...input.args,
      ...(broadcast?.input ?? []),
      '-map',
      input.video,
      '-map',
      broadcast?.audioMap ?? input.audio,
      ...video.output,
      '-c:a',
      'aac',
      '-b:a',
      `${camera.audioBitrateKbps}k`,
      '-ar',
      '48000',
      '-ac',
      '2',
      ...teeOutputArgs({ youtubeUrl, append }),
    ]
  }
}

interface CameraStream {
  hlsDir: string
  youtubeUrl: string | null
  camera: CameraSettings
  signal: AbortSignal
}

async function tryToStart({
  hlsDir,
  youtubeUrl,
  camera,
  signal,
}: CameraStream): Promise<void> {
  const devices = await chosenDevices(camera)
  const attempts = attemptsFor(await pickVideoEncoder())
  for (const [index, attempt] of attempts.entries()) {
    signal.throwIfAborted()
    try {
      await startStreamEngine({
        source: 'camera',
        hlsDir,
        youtubeUrl,
        encoder: attempt.encoder,
        secrets: youtubeUrl ? [youtubeUrl.split('/').at(-1) as string] : [],
        args: cameraArgs(camera, devices, youtubeUrl, attempt),
        findProblem: (search) => findCaptureProblem(camera, search),
      })
      return
    } catch (error) {
      if (signal.aborted || index === attempts.length - 1) throw error
      logger.warning(
        `The camera did not start (${attempt.encoder}, ${attempt.deviceMode ? `${camera.resolution} ${camera.fps} fps` : 'its own size'}): ${error instanceof Error ? error.message : error}`,
      )
    }
  }
}

/**
 * The `camera` source: FFmpeg captures the camera and microphone, encodes
 * them (the GPU's encoder when there is one) and sends them to YouTube and
 * the local HLS folder. `signal` (Stop) ends it between steps: no further
 * attempt starts once it is aborted. A failed start throws a
 * StreamStartError with what is wrong with the camera or the microphone.
 */
export async function startCameraStream(stream: CameraStream): Promise<void> {
  const { camera, signal } = stream
  await endProblemSearch()
  try {
    await tryToStart(stream)
  } catch (error) {
    if (signal.aborted) throw error
    throw new StreamStartError(error, await findCaptureProblem(camera, signal))
  }
}
