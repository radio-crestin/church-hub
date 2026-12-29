import { wingAddress } from './wingRoutingAddresses'
import {
  sameWingSource,
  type WingSource,
  wingChannelSources,
  wingSourceAt,
  wingSourceName,
} from './wingSource'
import type { RoutingSnapshot } from '../types'
import { PLAYBACK_CHANNELS } from '../usbChannels'

export interface WingSend {
  /** Null: the send carries nothing. */
  source: WingSource | null
  /** "In 3", "Bus 3 L"; "USB 5" for a send that carries nothing. */
  input: string
  /** The channels that take the same input, and the side of theirs it is when it is one of a stereo pair. */
  channels: number[]
  side?: 'L' | 'R'
}

/** What a WING's USB send carries as the routing stands, and whose sound it is. */
export function wingSendCarries(
  { values }: RoutingSnapshot,
  usb: number,
): WingSend {
  const source = wingSourceAt(values, wingAddress.send(usb))
  if (!source) return { source, input: `USB ${usb}`, channels: [] }
  const channels: number[] = []
  let side: WingSend['side']
  for (let ch = 1; ch <= PLAYBACK_CHANNELS.wing; ch++) {
    const taken = wingChannelSources(values, ch)
    const at = taken.findIndex((one) => sameWingSource(one, source))
    if (at < 0) continue
    channels.push(ch)
    if (taken.length === 2) side ??= at === 0 ? 'L' : 'R'
  }
  return {
    source,
    input: wingSourceName(source),
    channels,
    ...(side && { side }),
  }
}
