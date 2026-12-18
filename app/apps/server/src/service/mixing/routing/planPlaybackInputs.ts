import { blockChannels } from './blockChannels'
import { blockOf } from './blockOf'
import { compactList } from './compactList'
import { planXairUsbReturn } from './planXairUsbReturn'
import type { RoutingChange, RoutingSnapshot } from './types'
import { PLAYBACK_CHANNELS } from './usbChannels'
import { x32InputSet } from './x32InputSet'
import { xairStripLabel } from './xairStripLabel'
import { MixingInputError } from '../console/mixingErrors'

export interface PlaybackRouting {
  changes: RoutingChange[]
  /** Channels that will hear USB, including the ones that share a block with a chosen channel (X32). */
  channelsOnUsb: number[]
  /** Blocks switched whole, other strips that hear the same USB channel, a return that played another USB pair. */
  notes: string[]
}

/**
 * The changes that make the chosen channels take their signal from their USB returns (USB N → channel N; X Air
 * 17-18 the aux return). The X32 (and the practice mixer) switches whole blocks of 8: the other channels of a block
 * hear the card too, silent unless a track plays to them.
 */
export function planPlaybackInputs(
  snapshot: RoutingSnapshot,
  channels: number[],
): PlaybackRouting {
  const kind = snapshot.kind
  const max = PLAYBACK_CHANNELS[kind]
  const bad = channels.filter((c) => !Number.isInteger(c) || c < 1 || c > max)
  if (bad.length) {
    throw new MixingInputError(
      `Channels must be 1-${max} on ${kind === 'xair' ? 'an X Air' : 'an X32'}: ${bad.join(', ')}`,
    )
  }
  const changes: RoutingChange[] = []
  const notes: string[] = []
  const add = (change: RoutingChange) => {
    if (!changes.some((c) => c.address === change.address)) changes.push(change)
  }
  const unique = [...new Set(channels)].sort((a, b) => a - b)
  if (kind === 'xair') {
    const strips = unique.map((c) => (c <= 16 ? c : 17))
    const conflicts: string[] = []
    for (const channel of unique) {
      if (channel === 18 && unique.includes(17)) continue
      const route = planXairUsbReturn(
        snapshot,
        channel,
        channel <= 16 ? channel : 17,
      )
      route.changes.forEach(add)
      if (route.played) {
        notes.push(
          `${xairStripLabel(channel)} played USB ${route.played.join('-')}; it plays USB ${route.plays.join('-')} until playback stops.`,
        )
      }
      for (const listener of route.listeners) {
        if (strips.includes(listener.strip)) continue
        const line = `${listener.label.charAt(0).toUpperCase()}${listener.label.slice(1)} also plays USB ${listener.plays.join('-')}: it would get the track for ${xairStripLabel(channel)} too.`
        if (!conflicts.includes(line)) conflicts.push(line)
      }
    }
    const onUsb = unique.flatMap((c) => (c <= 16 ? [c] : [17, 18]))
    return {
      changes,
      channelsOnUsb: [...new Set(onUsb)],
      notes: [...notes, ...conflicts],
    }
  }
  const set = x32InputSet(snapshot)
  const blocks = [...new Set(unique.map(blockOf))]
  for (const block of blocks) {
    const address = `/config/routing/${set}/${block}`
    const value = `CARD${block}`
    const from = snapshot.values[address]
    if (from !== undefined && String(from) === value) continue
    add({
      address,
      value,
      ...(from !== undefined && { from }),
      purpose: `Channels ${block} play card ${block}`,
    })
  }
  const onUsb = blocks.flatMap(blockChannels)
  const extra = onUsb.filter((c) => !unique.includes(c))
  if (extra.length) {
    notes.push(
      `The X32 switches inputs in blocks of 8: ${extra.length === 1 ? 'channel' : 'channels'} ${compactList(extra)} also ${extra.length === 1 ? 'hears' : 'hear'} the USB card (silent) until playback stops.`,
    )
  }
  if (set === 'PLAY') {
    notes.push(
      'The console uses its PLAY input routing (routswitch), so that set is changed.',
    )
  }
  return { changes, channelsOnUsb: onUsb, notes }
}
