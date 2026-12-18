import type { Draft } from './draft'
import { channelText, setupText } from './setupText'
import { rawText } from '../../planText/rawText'
import type { ChannelPlan } from '../types'

/**
 * What a re-patch changes outside the plan: an X Air USB send at a channel
 * tap records the strip, so its track now carries another input; saved mixes
 * and recordings that name channels by number still name the old ones.
 */
export function movedWarnings(
  draft: Draft,
  channels: ChannelPlan[],
  freed: number[],
): void {
  const moved = channels.filter((c) => c.fromChannel !== c.channel)
  if (moved.length === 0) return
  const at = (n: number) => channels.find((c) => c.channel === n)
  for (const send of draft.now?.usbSends ?? []) {
    const n = send.channel
    const now = at(n)
    if (!freed.includes(n) && (!now || now.fromChannel === n)) continue
    const after = now
      ? setupText('channelIs', { channel: channelText(n, now.name) })
      : setupText('channelBlank', {
          n,
          to: channels.find((c) => c.fromChannel === n)?.channel ?? '',
        })
    draft.warnings.push(
      setupText('usbTrackMoved', {
        usb: send.usb,
        carries: rawText(send.carries),
        after,
      }),
    )
  }
  draft.warnings.push(
    setupText('repatched', {
      moves: moved.map((c) =>
        setupText('move', { name: c.name, from: c.fromChannel, to: c.channel }),
      ),
    }),
  )
}
