import type { MixerInput, MixerInputChannel } from './types'
import type { AudioDevice } from '../../audio/types'

const MICROPHONE = /\b(mic|microphone|microfon|webcam|camera|headset)\b/i
const LINE = /\b(line|linie|aux|phono|stereo|bluetooth)\b/i
/** What a computer plays, offered as an input: it would mix its own output in again. */
const LOOPBACK = /^monitor of |loopback/i
/** ALSA lists each card many times over; these are the ones that aren't an input of their own. */
const ALSA_ALIAS =
  /:(dmix|dsnoop|surround\d*|front|rear|center_lfe|side|iec958|hdmi|plughw|usbstream|oss|jack|speex\w*|upmix|vdownmix|samplerate|lavrate)\b/

function kindOf({ name, inputs }: AudioDevice): MixerInput['kind'] {
  if (inputs <= 2 && MICROPHONE.test(name)) return 'microphone'
  return inputs === 2 && LINE.test(name) ? 'line' : 'card'
}

function channelsOf(
  kind: MixerInput['kind'],
  { name, inputs }: AudioDevice,
): MixerInputChannel[] {
  // A microphone in stereo hears one person twice.
  if (kind === 'microphone' || inputs === 1)
    return [{ source: 1, name, pan: 0 }]
  if (kind === 'line') {
    return [
      { source: 1, name: `${name} L`, pan: -1 },
      { source: 2, name: `${name} R`, pan: 1 },
    ]
  }
  return Array.from({ length: inputs }, (_, i) => ({
    source: i + 1,
    name: `${name} ${i + 1}`,
    pan: 0,
  }))
}

/**
 * The sound inputs of this computer a mixer can take, but the console's card (`consoleDeviceId`): each once, the
 * computer's own choice first. ASIO is left out: a program opens one such driver at a time, and the console may need it.
 */
export function computerInputs(
  devices: AudioDevice[],
  consoleDeviceId: string | null,
): MixerInput[] {
  const usable = devices.filter(
    (d, i) =>
      d.inputs > 0 &&
      d.id !== 'null' &&
      d.id !== consoleDeviceId &&
      d.host !== 'ASIO' &&
      !LOOPBACK.test(d.name) &&
      !(d.host === 'ALSA' && ALSA_ALIAS.test(d.id)) &&
      devices.findIndex((o) => o.name === d.name && o.host === d.host) === i,
  )
  return usable
    .map((device) => {
      const kind = kindOf(device)
      return {
        kind,
        device: { id: device.id, name: device.name },
        name: device.name,
        channels: channelsOf(kind, device),
        isDefault: device.defaultInput,
      }
    })
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
}
