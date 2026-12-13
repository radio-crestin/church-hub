import { parseAvfoundationDevices } from './parseAvfoundationDevices'
import { parseDeviceSources } from './parseDeviceSources'
import { parseDshowDevices } from './parseDshowDevices'
import { isTestCamera, TEST_CAMERA_DEVICES } from './testCamera'
import { runFfmpeg } from '../ffmpeg/runFfmpeg'
import type { CaptureDevices } from '../types'

/**
 * The cameras and microphones FFmpeg can capture on this computer, as each
 * OS's capture API lists them: AVFoundation (macOS), DirectShow (Windows),
 * Video4Linux2 and PulseAudio (Linux, PipeWire's included).
 */
export async function listCaptureDevices(): Promise<CaptureDevices> {
  if (isTestCamera()) return TEST_CAMERA_DEVICES
  if (process.platform === 'darwin') {
    const run = await runFfmpeg([
      '-f',
      'avfoundation',
      '-list_devices',
      'true',
      '-i',
      '',
    ])
    return parseAvfoundationDevices(run.stderr)
  }
  if (process.platform === 'win32') {
    const run = await runFfmpeg([
      '-f',
      'dshow',
      '-list_devices',
      'true',
      '-i',
      'dummy',
    ])
    return parseDshowDevices(run.stderr)
  }
  const [video, audio] = await Promise.all([
    runFfmpeg(['-sources', 'v4l2']),
    runFfmpeg(['-sources', 'pulse']),
  ])
  return {
    video: parseDeviceSources(video.stdout),
    audio: parseDeviceSources(audio.stdout),
  }
}
