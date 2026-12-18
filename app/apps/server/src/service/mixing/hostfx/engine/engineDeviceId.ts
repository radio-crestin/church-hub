import { listAudioDevices } from '../../audio/listAudioDevices'
import { mixingLogger } from '../../logger'

/**
 * The device the engine opens: the one chosen, or, when automatic, the
 * console's USB interface (the first device that looks like a mixer's).
 * Undefined when automatic finds none: the engine then says no device is
 * chosen, and the slots wait.
 */
export async function engineDeviceId(
  chosen: string,
): Promise<string | undefined> {
  if (chosen) return chosen
  const devices = await listAudioDevices(true).catch((error: unknown) => {
    mixingLogger.warn('Host FX: listing the sound cards failed', {
      error: error instanceof Error ? error.message : String(error),
    })
    return []
  })
  const mixer = devices.find((device) => device.mixer)
  if (!mixer) mixingLogger.info('Host FX: no console USB interface found')
  return mixer?.id
}
