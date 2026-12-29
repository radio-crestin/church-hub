import { listAudioDevices } from '../../audio/listAudioDevices'
import type { AudioDevice } from '../../audio/types'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import { PRACTICE_AUDIO_DEVICE } from '../../listen/practiceAudioDevice'
import { type PlanText, text } from '../../planText/planText'
import type { ConsoleKind } from '../../types'
import { getConsoleAudioDevice } from '../consoleAudioDevices'

/** The USB channels a console's interface has. */
const USB_CHANNELS: Record<ConsoleKind, number> = {
  x32: 32,
  practice: 32,
  xair: 18,
  wing: 48,
}

export interface PickedAudioDevice {
  device: AudioDevice
  /** The channels it carries for this console (inputs or outputs, at most the console's USB channels). */
  channels: number
  /** Why it carries fewer than the console sends, when it does. */
  why?: PlanText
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
    return { device: PRACTICE_AUDIO_DEVICE, channels: USB_CHANNELS.practice }
  }
  const saved = getConsoleAudioDevice(consoleKey)
  const devices = await listAudioDevices()
  const wanted = given ?? saved?.id
  const device = wanted
    ? (devices.find((d) => d.id === wanted || d.name === wanted) ??
      (wanted === PRACTICE_AUDIO_DEVICE.id ? PRACTICE_AUDIO_DEVICE : undefined))
    : devices.find((d) => d.mixer && count(d) > 0)
  if (!device) {
    if (given) {
      throw new MixingInputError(
        `No sound card "${given}" on this computer. See osc_list_audio_devices.`,
      )
    }
    if (saved) {
      throw new MixingConflictError(
        `The sound card saved for this console, "${saved.name}", is not on this computer: plug it in, or choose another (osc_set_audio_device).`,
        text('card.savedMissing', { card: saved.name }),
      )
    }
    throw new MixingConflictError(
      'No console USB audio interface found on this computer: connect the console by USB, or pass audioDevice (osc_list_audio_devices).',
      text('card.none'),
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
        ? text('card.wasapi', { card: device.name, count: count(device), usb })
        : text(direction === 'input' ? 'card.inputs' : 'card.outputs', {
            card: device.name,
            count: count(device),
          })
      : undefined
  return {
    device,
    channels,
    ...(why && { why }),
    ...(!given && saved?.sampleRate && { sampleRate: saved.sampleRate }),
  }
}
