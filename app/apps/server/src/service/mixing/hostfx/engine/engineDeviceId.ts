import { listAudioDevices } from '../../audio/listAudioDevices'
import { mixingLogger } from '../../logger'
import { getActiveConsole } from '../../tools/getActiveConsole'

/** The practice mixer's sound card in the audio process: a band on its inputs (not listed). */
const PRACTICE_CARD = 'practice'

/**
 * The device the engine opens: the one chosen, or, when automatic, the
 * console's USB interface: the practice mixer's own card, else the first
 * device that looks like a mixer's. Undefined when automatic finds none: the
 * engine then says no device is chosen, and the slots wait.
 */
export async function engineDeviceId(
  chosen: string,
): Promise<string | undefined> {
  if (chosen) return chosen
  const { console, status } = getActiveConsole()
  if ((console ?? status.console)?.kind === 'practice') return PRACTICE_CARD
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
