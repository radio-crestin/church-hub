import { wingConnectionInUse, wingSourceAt } from './wingSource'
import { type PlanText, text } from '../../planText/planText'
import { stripText } from '../../planText/stripText'
import { usbText } from '../../planText/usbText'
import type { PlaybackRouting } from '../planPlaybackInputs'
import type { RoutingChange, RoutingSnapshot } from '../types'
import { PLAYBACK_CHANNELS } from '../usbChannels'

/** The changes that make the chosen channels of a WING play their own USB return (USB N → channel N), one by one. */
export function planWingPlayback(
  { values }: RoutingSnapshot,
  channels: number[],
): PlaybackRouting {
  const changes: RoutingChange[] = []
  const notes: PlanText[] = []
  for (const channel of channels) {
    const { group, input } = wingConnectionInUse(values, channel)
    for (const [address, value] of [
      [group, 'USB'],
      [input, channel],
    ] as const) {
      const from = values[address]
      if (from !== undefined && String(from) === String(value)) continue
      changes.push({
        address,
        value,
        ...(from !== undefined && { from }),
        purpose: text('purpose.plays', {
          what: stripText('wing', channel),
          usb: usbText([channel]),
        }),
      })
    }
  }
  for (let other = 1; other <= PLAYBACK_CHANNELS.wing; other++) {
    if (channels.includes(other)) continue
    const plays = wingUsbReturn(values, other)
    if (plays === null || !channels.includes(plays)) continue
    notes.push(
      text('note.playbackAlsoHears', {
        listener: stripText('wing', other),
        usb: usbText([plays]),
        strip: stripText('wing', plays),
      }),
    )
  }
  return { changes, channelsOnUsb: channels, notes }
}

/** The USB return a channel plays now, or null. */
export function wingUsbReturn(
  values: RoutingSnapshot['values'],
  channel: number,
): number | null {
  const source = wingSourceAt(values, wingConnectionInUse(values, channel))
  return source?.group === 'USB' ? source.input : null
}
