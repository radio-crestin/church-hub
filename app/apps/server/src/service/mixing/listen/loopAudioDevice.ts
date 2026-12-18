import { PRACTICE_AUDIO_DEVICE } from './practiceAudioDevice'
import { listAudioDevices } from '../audio/listAudioDevices'
import type { AudioDevice } from '../audio/types'
import { currentSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'

/**
 * The sound card the console's USB comes in on: the one asked for, else the
 * practice mixer's own card while it is connected, else the first that looks
 * like a mixer.
 */
export async function loopAudioDevice(
  requested?: string,
): Promise<AudioDevice> {
  if (requested === PRACTICE_AUDIO_DEVICE.id) return PRACTICE_AUDIO_DEVICE
  if (!requested && currentSession()?.address.kind === 'practice') {
    return PRACTICE_AUDIO_DEVICE
  }
  const devices = await listAudioDevices()
  const found = requested
    ? devices.find((d) => d.id === requested || d.name === requested)
    : devices.find((d) => d.mixer && d.inputs > 0)
  if (found) return found
  throw new MixingInputError(
    requested
      ? `No audio device ${requested} on this computer (osc_list_audio_devices lists them)`
      : "The console's USB audio isn't on this computer: plug in its USB cable (osc_list_audio_devices lists what is here), or name the device with audioDevice",
  )
}
