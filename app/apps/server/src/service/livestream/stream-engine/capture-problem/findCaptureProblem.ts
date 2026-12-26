import { obsHasCamera } from './obsHasCamera'
import { probeDevice } from './probeDevice'
import { createLogger } from '../../../../utils/logger'
import { listCaptureDevices } from '../devices/listCaptureDevices'
import { isTestCamera } from '../devices/testCamera'
import type { CameraSettings, CaptureDevice, CaptureProblem } from '../types'

const logger = createLogger('stream-engine')

/** What is wrong with the device chosen (null: the first one), if anything. */
async function problemOf(
  kind: 'video' | 'audio',
  chosen: { id: string | null; name: string | null },
  listed: CaptureDevice[],
  signal: AbortSignal,
): Promise<CaptureProblem | null> {
  const problem = {
    kind: 'capture',
    device: kind === 'video' ? 'camera' : 'microphone',
    usedBy: null,
  } as const
  const device = chosen.id
    ? listed.find(({ id }) => id === chosen.id)
    : listed[0]
  if (!device) {
    return chosen.id
      ? { ...problem, reason: 'missing', name: chosen.name }
      : { ...problem, reason: 'none', name: null }
  }
  const { id, name } = device
  const reason = await probeDevice(kind, id, signal)
  if (!reason) return null
  const inObs =
    kind === 'video' && reason === 'busy' && (await obsHasCamera(id))
  return { ...problem, reason, name, usedBy: inObs ? 'OBS' : null }
}

/**
 * Why the camera source gives no stream: each of its devices is looked up
 * and opened alone, the camera first. Null when both open (the fault is
 * elsewhere) or when it can't be told; the log has FFmpeg's words.
 */
export async function findCaptureProblem(
  camera: CameraSettings,
  signal: AbortSignal,
): Promise<CaptureProblem | null> {
  if (isTestCamera()) return null
  try {
    const devices = await listCaptureDevices()
    const video = { id: camera.videoDevice, name: camera.videoDeviceName }
    const problem = await problemOf('video', video, devices.video, signal)
    // No microphone picked and none there: the stream is silent, not broken.
    const noAudio =
      camera.audioDevice === 'none' ||
      (camera.audioDevice === null && devices.audio.length === 0)
    if (problem || noAudio) return problem
    const audio = { id: camera.audioDevice, name: camera.audioDeviceName }
    return await problemOf('audio', audio, devices.audio, signal)
  } catch (error) {
    logger.warning(`Why the camera didn't start is not known: ${error}`)
    return null
  }
}
