import { channelSocket } from './channelSocket'
import { compactList } from './compactList'
import { namedChannel } from './namedChannel'
import { usbSource } from './usbSource'
import { consoleLayout } from '../../console/consoleLayout'
import { channelsText } from '../../planText/channelsText'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import type {
  ChannelNames,
  RoutingKind,
  RoutingSnapshot,
} from '../../routing/types'
import { xairPatchOf } from '../../routing/xairPatchOf'

export interface RecordedTrack {
  /** Track label ("Track 12") and the channel it was proposed on. */
  label: string
  channel: number
  key: string
}

export interface UsbCoverage {
  /** "Ch 15-16 weren't recorded: the DAW recorded USB 1-16 only." */
  notRecorded?: PlanText
  missing: number[]
  /** A recorded track whose input is also a missing channel's: offered to play into it instead. */
  copies: Array<{ key: string; channel: number; text: PlanText }>
}

/**
 * Which channels no recorded USB channel carries, and for each a recorded track on the same input socket (two
 * channels patched to one input): its recording is the only one of that source.
 */
export function usbCoverage(
  kind: RoutingKind,
  snapshot: RoutingSnapshot | null,
  recordedUsb: number[],
  recorded: RecordedTrack[],
  names: ChannelNames,
): UsbCoverage {
  const channels = consoleLayout(kind).counts.channel
  if (recordedUsb.length === 0 || (kind !== 'x32' && !snapshot))
    return { missing: [], copies: [] }
  const carried = new Set(
    recordedUsb.flatMap(
      (usb) => usbSource(kind, usb, snapshot, names).channels,
    ),
  )
  const missing = Array.from({ length: channels }, (_, i) => i + 1).filter(
    (c) => !carried.has(c),
  )
  if (missing.length === 0) return { missing, copies: [] }
  const notRecorded = text('import.notRecorded', {
    count: missing.length,
    channels: channelsText(missing),
    usb: compactList(recordedUsb),
  })
  const copies: UsbCoverage['copies'] = []
  const patchKnown =
    kind === 'xair' &&
    snapshot &&
    [...xairPatchOf(snapshot).values()].some((index) => index !== undefined)
  if (patchKnown) {
    for (const m of missing) {
      const socket = channelSocket(snapshot, m)
      if (socket === undefined) continue
      for (const r of recorded) {
        if (r.channel === m || channelSocket(snapshot, r.channel) !== socket)
          continue
        copies.push({
          key: r.key,
          channel: m,
          text: text('import.sameInput', {
            track: r.label,
            channel: rawText(namedChannel(r.channel, names)),
            socket,
            missing: rawText(namedChannel(m, names)),
            n: m,
          }),
        })
      }
    }
  }
  return { notRecorded, missing, copies }
}
