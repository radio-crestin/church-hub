import { listAudioDevices } from '../../audio/listAudioDevices'
import type { CaptureSetup } from '../../capture/types'
import { currentSession } from '../../console/consoleConnection'
import { MixingInputError } from '../../console/mixingErrors'

/** The practice mixer's USB card in the audio process: a band on its inputs, its outputs discarded. */
const PRACTICE_DEVICE = { id: 'practice', name: 'practice mixer usb' }

/**
 * The audio process's device the setup records from, matched by id or name
 * among the sound cards; the practice mixer's USB card while the practice
 * mixer is connected and the setup names it.
 */
export async function resolveSweepDevice(setup: CaptureSetup): Promise<string> {
  const { inputDevice, outputDevice } = setup.computer
  if (outputDevice && outputDevice !== inputDevice) {
    throw new MixingInputError(
      `${setup.name} plays on ${outputDevice} and records on ${inputDevice}: a sweep plays and records on one sound card, so its recording starts with the stimulus. Use one card for both.`,
    )
  }
  const wanted = inputDevice.trim().toLowerCase()
  if (
    currentSession()?.address.kind === 'practice' &&
    (wanted === PRACTICE_DEVICE.id || wanted === PRACTICE_DEVICE.name)
  ) {
    return PRACTICE_DEVICE.id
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
  return found.id
}
