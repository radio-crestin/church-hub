import { wingAddress } from './wingRoutingAddresses'
import { wingSendCarries } from './wingSendCarries'
import {
  isWingMix,
  sameWingSource,
  type WingSource,
  wingChannelSources,
  wingSourceName,
} from './wingSource'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import type { RoutingChange, RoutingSnapshot } from '../types'
import { PLAYBACK_CHANNELS } from '../usbChannels'

export interface WingSendsPlan {
  changes: RoutingChange[]
  /** Channels whose input found no send left. */
  missing: number[]
}

/** Nothing worth a track: no input, or one that comes from the computer itself. */
const NOT_RECORDED = ['USB', 'OSC']

/**
 * The changes that give each channel's input a USB send of its own, before any processing: channel N on USB N where
 * that is free, both sides of a stereo input. A send that carries it already stays, and one that carries a mix (a
 * livestream's Main, a bus) or that somebody holds (`reserved`) is never taken. `carried`: the sends the computer
 * records; `chosen`: only these channels.
 */
export function planWingSends(
  snapshot: RoutingSnapshot,
  reserved: ReadonlySet<string>,
  carried: number,
  chosen?: number[],
): WingSendsPlan {
  const { values } = snapshot
  const sends = Array.from({ length: carried }, (_, i) => ({
    usb: i + 1,
    ...wingSendCarries(snapshot, i + 1),
  }))
  const channels =
    chosen ?? Array.from({ length: PLAYBACK_CHANNELS.wing }, (_, i) => i + 1)
  const wanted: Array<{ channel: number; source: WingSource; right: boolean }> =
    []
  for (const channel of channels) {
    wingChannelSources(values, channel).forEach((source, side) => {
      if (NOT_RECORDED.includes(source.group)) return
      if (wanted.some((w) => sameWingSource(w.source, source))) return
      wanted.push({ channel, source, right: side === 1 })
    })
  }
  const carries = (source: WingSource) =>
    sends.find((s) => s.source && sameWingSource(s.source, source))
  const kept = new Set(wanted.map((w) => carries(w.source)?.usb))
  const free = sends.filter(
    ({ usb, source }) =>
      !kept.has(usb) &&
      !(source && isWingMix(source)) &&
      !Object.values(wingAddress.send(usb)).some((a) => reserved.has(a)),
  )
  const take = (usb?: number) => {
    const at = usb === undefined ? 0 : free.findIndex((s) => s.usb === usb)
    return at < 0 ? undefined : free.splice(at, 1)[0]
  }
  // Each channel's own number first, so the other sides and the rest never push a channel off its place.
  const placed = new Map(
    wanted
      .filter((w) => !carries(w.source) && !w.right)
      .map((w) => [w, take(w.channel)]),
  )
  const changes: RoutingChange[] = []
  const missing = new Set<number>()
  for (const want of wanted) {
    const { channel, source } = want
    if (carries(source)) continue
    const send = placed.get(want) ?? take()
    if (!send) {
      missing.add(channel)
      continue
    }
    const { group, input } = wingAddress.send(send.usb)
    const purpose = text('purpose.usbCarries', {
      usb: send.usb,
      what: rawText(wingSourceName(source)),
    })
    for (const [address, value] of [
      [group, source.group],
      [input, source.input],
    ] as const) {
      const from = values[address]
      if (from !== undefined && String(from) === String(value)) continue
      changes.push({
        address,
        value,
        ...(from !== undefined && { from }),
        purpose,
      })
    }
  }
  return { changes, missing: [...missing] }
}
