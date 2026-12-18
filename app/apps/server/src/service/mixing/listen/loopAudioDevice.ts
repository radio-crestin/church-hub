import { listAudioDevices } from '../audio/listAudioDevices'
import type { AudioDevice } from '../audio/types'
import { MixingInputError } from '../console/mixingErrors'

/** The sound card the console's USB comes in on: the one asked for, else the first that looks like a mixer. */
export async function loopAudioDevice(
  requested?: string,
): Promise<AudioDevice> {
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
