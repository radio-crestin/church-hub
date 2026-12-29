import {
  type WingConnection,
  wingAddress,
  wingSourceModeAddress,
} from './wingRoutingAddresses'
import type { RoutingSnapshot } from '../types'
import { PLAYBACK_CHANNELS } from '../usbChannels'

/** A sound inside a WING: an input socket, a bus, a USB return… */
export interface WingSource {
  group: string
  input: number
}

type Values = RoutingSnapshot['values']

/** What an output carries or a channel takes; null for nothing, or when the WING didn't say. */
export function wingSourceAt(
  values: Values,
  { group, input }: WingConnection,
): WingSource | null {
  const from = values[group]
  const number = Number(values[input])
  if (from === undefined || from === 'OFF' || !Number.isInteger(number)) {
    return null
  }
  return { group: String(from), input: number }
}

/** The connection a channel plays from now: its main one, or its alternative one while it is switched to it. */
export const wingConnectionInUse = (
  values: Values,
  channel: number,
): WingConnection =>
  values[wingAddress.playsAlternative(channel)] === 'ON'
    ? wingAddress.alternative(channel)
    : wingAddress.source(channel)

/** Where the WING says whether what its channels take is stereo: read once their sources are known. */
export function wingSourceModes(values: Values): string[] {
  const modes = new Set<string>()
  for (let channel = 1; channel <= PLAYBACK_CHANNELS.wing; channel++) {
    const source = wingSourceAt(values, wingConnectionInUse(values, channel))
    const mode = source && wingSourceModeAddress(source.group, source.input)
    if (mode) modes.add(mode)
  }
  return [...modes]
}

/** What a channel takes: one source, or the two sides of a stereo input. */
export function wingChannelSources(
  values: Values,
  channel: number,
): WingSource[] {
  const source = wingSourceAt(values, wingConnectionInUse(values, channel))
  if (!source) return []
  const mode = wingSourceModeAddress(source.group, source.input)
  if (!mode || (values[mode] ?? 'M') === 'M') return [source]
  const left = source.input - ((source.input + 1) % 2)
  return [
    { ...source, input: left },
    { ...source, input: left + 1 },
  ]
}

export const sameWingSource = (a: WingSource, b: WingSource) =>
  a.group === b.group && a.input === b.input

/** The WING's own mixes: what a send carrying one is for is somebody's choice, never taken for an input. */
const MIXES = ['BUS', 'MAIN', 'MTX', 'SEND', 'MON', 'USR']
export const isWingMix = ({ group }: WingSource) => MIXES.includes(group)

const GROUP_NAMES: Record<string, string> = {
  LCL: 'In',
  AUX: 'Aux in',
  A: 'AES50 A',
  B: 'AES50 B',
  C: 'AES50 C',
  SC: 'StageConnect',
  CRD: 'Card',
  MOD: 'Module',
  PLAY: 'Player',
  AES: 'AES in',
  USR: 'User signal',
  OSC: 'Oscillator',
  SEND: 'FX send',
  MON: 'Monitor',
}
/** The mixes in stereo: BUS 5 and 6 are the two sides of Bus 3. */
const STEREO_NAMES: Record<string, string> = {
  BUS: 'Bus',
  MAIN: 'Main',
  MTX: 'Matrix',
}

/** "In 3", "AES50 A 12", "Bus 3 L", "Main 1 R". */
export function wingSourceName({ group, input }: WingSource): string {
  const stereo = STEREO_NAMES[group]
  if (stereo)
    return `${stereo} ${Math.ceil(input / 2)} ${input % 2 ? 'L' : 'R'}`
  return `${GROUP_NAMES[group] ?? group} ${input}`
}
