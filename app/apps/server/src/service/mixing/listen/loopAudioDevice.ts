import { PRACTICE_AUDIO_DEVICE } from './practiceAudioDevice'
import { listAudioDevices } from '../audio/listAudioDevices'
import type { AudioDevice } from '../audio/types'
import { currentSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { getConsoleAudioDevice } from '../recordings/consoleAudioDevices'
import { currentConsole } from '../recordings/currentConsole'
import { listRecordings } from '../recordings/listRecordings'
import { routingHolders } from '../routing/routingHolders'

/**
 * The sound card the console's USB comes in on: the one asked for, else the
 * practice mixer's own card while it is connected, else the one a running
 * recording records from, else the one saved for the console, else the first
 * that looks like a mixer. A listen and the monitor then share the
 * recording's stream instead of opening the same card twice under another
 * name (ASIO beside WASAPI), and at the rate the recording wants, so
 * neither refuses the other.
 */
export async function loopAudioDevice(requested?: string): Promise<LoopCard> {
  if (requested === PRACTICE_AUDIO_DEVICE.id) {
    return { device: PRACTICE_AUDIO_DEVICE }
  }
  const session = currentSession()
  if (!requested && session?.address.kind === 'practice') {
    return { device: PRACTICE_AUDIO_DEVICE }
  }
  const card = session ? consoleCard() : {}
  const wanted = requested ?? card.id
  const devices = await listAudioDevices()
  const found = wanted
    ? devices.find((d) => d.id === wanted || d.name === wanted)
    : devices.find((d) => d.mixer && d.inputs > 0)
  if (found) {
    return {
      device: found,
      ...(found.id === card.id &&
        card.sampleRate && { sampleRate: card.sampleRate }),
    }
  }
  throw new MixingInputError(
    requested
      ? `No audio device ${requested} on this computer (osc_list_audio_devices lists them)`
      : wanted
        ? `The console's sound card ${wanted} isn't on this computer: plug in its USB cable, or name the device with audioDevice (osc_list_audio_devices lists what is here)`
        : "The console's USB audio isn't on this computer: plug in its USB cable (osc_list_audio_devices lists what is here), or name the device with audioDevice",
  )
}

export interface LoopCard {
  device: AudioDevice
  /**
   * The rate to open it at when nothing has it open yet: the running recording's, else the one saved for the
   * console, as a recording would open it; left out, the card's default.
   */
  sampleRate?: number
}

/** The card a running recording of this console records from, else the one saved for it, with its rate. */
function consoleCard(): { id?: string; sampleRate?: number } {
  const { key } = currentConsole()
  const running = routingHolders.get(key)
  const recording =
    running?.kind === 'recording' ? listRecordings(running.id)[0] : undefined
  if (recording?.audioDeviceId) {
    return { id: recording.audioDeviceId, sampleRate: recording.sampleRate }
  }
  const saved = getConsoleAudioDevice(key)
  return { id: saved?.id, sampleRate: saved?.sampleRate ?? undefined }
}
