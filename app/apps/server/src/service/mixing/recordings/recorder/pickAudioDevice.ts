import { listAudioDevices } from '../../audio/listAudioDevices'
import type { AudioDevice } from '../../audio/types'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import type { ConsoleKind } from '../../types'
import { getConsoleAudioDevice } from '../consoleAudioDevices'

/** The practice mixer's USB card in the audio process: a band on 32 inputs, its outputs discarded. */
export const PRACTICE_CARD: AudioDevice = {
  id: 'practice',
  name: 'Practice mixer USB',
  host: 'Null',
  inputs: 32,
  outputs: 32,
  sampleRates: [48000],
  defaultSampleRate: 48000,
  bufferSizes: null,
  mixer: true,
  defaultInput: false,
  defaultOutput: false,
  notes: [],
}

/** The USB channels a console's interface has. */
const USB_CHANNELS: Record<ConsoleKind, number> = {
  x32: 32,
  practice: 32,
  xair: 18,
}

export interface PickedAudioDevice {
  device: AudioDevice
  /** The channels it carries for this console (inputs or outputs, at most the console's USB channels). */
  channels: number
  /** Why it carries fewer than the console sends, when it does. */
  why?: string
  sampleRate?: number
}

/**
 * The sound card to record from (`direction` input) or play through (output): the one given (id or name), else the
 * one saved for the console, else the console's USB interface. The practice mixer always uses its own card.
 */
export async function pickAudioDevice(
  kind: ConsoleKind,
  consoleKey: string,
  direction: 'input' | 'output',
  given?: string,
): Promise<PickedAudioDevice> {
  const count = (d: AudioDevice) =>
    direction === 'input' ? d.inputs : d.outputs
  if (kind === 'practice' && !given) {
    return { device: PRACTICE_CARD, channels: USB_CHANNELS.practice }
  }
  const saved = getConsoleAudioDevice(consoleKey)
  const devices = await listAudioDevices()
  const wanted = given ?? saved?.id
  const device = wanted
    ? (devices.find((d) => d.id === wanted || d.name === wanted) ??
      (wanted === PRACTICE_CARD.id ? PRACTICE_CARD : undefined))
    : devices.find((d) => d.mixer && count(d) > 0)
  if (!device) {
    if (wanted) {
      throw new MixingInputError(
        `No sound card "${wanted}" on this computer. See osc_list_audio_devices.`,
      )
    }
    throw new MixingConflictError(
      'No console USB audio interface found on this computer: connect the console by USB, or pass audioDevice (osc_list_audio_devices).',
    )
  }
  if (count(device) === 0) {
    throw new MixingInputError(`"${device.name}" has no ${direction}s.`)
  }
  const usb = USB_CHANNELS[kind]
  const limit = direction === 'input' && !given ? saved?.channels : undefined
  const channels = Math.min(count(device), usb, limit ?? usb)
  const why =
    channels < usb && count(device) < usb
      ? device.notes.includes('wasapi-8-channels')
        ? `Windows shows "${device.name}" with ${count(device)} channels: install the console's ASIO driver to record all ${usb}.`
        : `"${device.name}" has ${count(device)} ${direction}s.`
      : undefined
  return {
    device,
    channels,
    ...(why && { why }),
    ...(!given && saved?.sampleRate && { sampleRate: saved.sampleRate }),
  }
}
