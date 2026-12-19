import type { CaptureSetup } from './types'
import { listAudioDevices } from '../audio/listAudioDevices'
import type { AudioDevice } from '../audio/types'
import { currentSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { PRACTICE_AUDIO_DEVICE } from '../listen/practiceAudioDevice'

/**
 * The sound card the setup records the mic from, matched by id or name among
 * the computer's cards; the practice mixer's USB card while the practice
 * mixer is connected and the setup names it.
 */
export async function computerInputDevice(
  setup: CaptureSetup,
): Promise<AudioDevice> {
  const { inputDevice } = setup.computer
  const wanted = inputDevice.trim().toLowerCase()
  if (
    currentSession()?.address.kind === 'practice' &&
    (wanted === PRACTICE_AUDIO_DEVICE.id ||
      wanted === PRACTICE_AUDIO_DEVICE.name.toLowerCase())
  ) {
    return PRACTICE_AUDIO_DEVICE
  }
  const devices = await listAudioDevices()
  const found =
    devices.find((d) => d.id === inputDevice) ??
    devices.find((d) => d.name.toLowerCase() === wanted)
  if (!found) {
    throw new MixingInputError(
      `No sound card "${inputDevice}" (${setup.name}) on this computer: ${devices.map((d) => `"${d.name}"`).join(', ')} (osc_list_audio_devices). Plug it in, or save the setup with one of them.`,
    )
  }
  return found
}
