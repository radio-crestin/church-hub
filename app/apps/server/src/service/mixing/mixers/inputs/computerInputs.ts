import type { MixerInput, MixerInputChannel } from './types'
import type { AudioDevice } from '../../audio/types'

const MICROPHONE = /\b(mic|microphone|microfon|webcam|camera|headset)\b/i
const LINE = /\b(line|linie|aux|phono|stereo|bluetooth)\b/i
/** What a computer plays, offered as an input: it would mix its own output in again. */
const LOOPBACK = /^monitor of |loopback/i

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

/** ALSA lists one card under several names of its own (`hw:CARD=Mic`, `plughw:CARD=Mic`): the card behind an id. */
const alsaCard = ({ id }: AudioDevice) => id.match(/CARD=([^,]+)/)?.[1] ?? id

const isSame = (a: AudioDevice, b: AudioDevice) =>
  a.id === b.id ||
  (a.host === 'ALSA' &&
    b.host === 'ALSA' &&
    a.name === b.name &&
    alsaCard(a) === alsaCard(b))

/** What each is called here: two microphones of one model have the same name, so the second is "… 2". */
function namesOf(devices: AudioDevice[]): string[] {
  const seen = new Map<string, number>()
  return devices.map(({ name }) => {
    const nth = (seen.get(name) ?? 0) + 1
    seen.set(name, nth)
    return nth === 1 ? name : `${name} ${nth}`
  })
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
      devices.findIndex((other) => isSame(other, d)) === i,
  )
  const names = namesOf(usable)
  return usable
    .map((device, i) => {
      const kind = kindOf(device)
      const name = names[i] ?? device.name
      return {
        kind,
        device: { id: device.id, name: device.name },
        name,
        channels: channelsOf(kind, { ...device, name }),
        isDefault: device.defaultInput,
      }
    })
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
}
