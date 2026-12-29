import { blockChannels } from './blockChannels'
import { blockOf } from './blockOf'
import { compactList } from './compactList'
import { planXairUsbReturn } from './planXairUsbReturn'
import type { RoutingChange, RoutingKind, RoutingSnapshot } from './types'
import { PLAYBACK_CHANNELS } from './usbChannels'
import { planWingPlayback } from './wing/planWingPlayback'
import { x32InputSet } from './x32InputSet'
import { MixingInputError } from '../console/mixingErrors'
import { type PlanText, text } from '../planText/planText'
import { stripText } from '../planText/stripText'
import { usbText } from '../planText/usbText'

export interface PlaybackRouting {
  changes: RoutingChange[]
  /** Channels that will hear USB, including the ones that share a block with a chosen channel (X32). */
  channelsOnUsb: number[]
  /** Blocks switched whole, other strips that hear the same USB channel, a return that played another USB pair. */
  notes: PlanText[]
}

const NAMES: Record<RoutingKind, string> = {
  x32: 'an X32',
  xair: 'an X Air',
  wing: 'a WING',
}

/** An X Air channel 1-16, or the aux return for 17-18. */
const stripOf = (channel: number) =>
  stripText('xair', channel <= 16 ? channel : 17)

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
      `Channels must be 1-${max} on ${NAMES[kind]}: ${bad.join(', ')}`,
    )
  }
  const changes: RoutingChange[] = []
  const notes: PlanText[] = []
  const add = (change: RoutingChange) => {
    if (!changes.some((c) => c.address === change.address)) changes.push(change)
  }
  const unique = [...new Set(channels)].sort((a, b) => a - b)
  if (kind === 'wing') return planWingPlayback(snapshot, unique)
  if (kind === 'xair') {
    const strips = unique.map((c) => (c <= 16 ? c : 17))
    const conflicts: PlanText[] = []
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
          text('note.playbackReturnMoved', {
            strip: stripOf(channel),
            played: usbText(route.played),
            plays: usbText(route.plays),
          }),
        )
      }
      for (const listener of route.listeners) {
        if (strips.includes(listener.channel)) continue
        const line = text('note.playbackAlsoHears', {
          listener: listener.label,
          usb: usbText(listener.plays),
          strip: stripOf(channel),
        })
        const said = JSON.stringify(line)
        if (!conflicts.some((c) => JSON.stringify(c) === said))
          conflicts.push(line)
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
      purpose: text('purpose.blockPlaysCard', { block }),
    })
  }
  const onUsb = blocks.flatMap(blockChannels)
  const extra = onUsb.filter((c) => !unique.includes(c))
  if (extra.length) {
    notes.push(
      text('note.playbackBlocks', {
        count: extra.length,
        list: compactList(extra),
      }),
    )
  }
  if (set === 'PLAY') {
    notes.push(text('note.playRouting'))
  }
  return { changes, channelsOnUsb: onUsb, notes }
}
