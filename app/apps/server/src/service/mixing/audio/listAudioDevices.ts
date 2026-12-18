import { audioRequest } from './audioSidecarClient'
import type { AudioDevice } from './types'

/**
 * The sound cards on this computer, the console's USB interface among them
 * (`mixer`), and the silent `null` device last. Kept by the audio process
 * until `refresh`, after a device was plugged in.
 */
export async function listAudioDevices(
  refresh = false,
): Promise<AudioDevice[]> {
  const { devices } = await audioRequest<{ devices: AudioDevice[] }>(
    'devices.list',
    { refresh },
  )
  return devices
}
