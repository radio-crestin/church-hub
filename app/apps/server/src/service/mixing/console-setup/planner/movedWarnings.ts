import type { Draft } from './draft'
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
      ? `Ch ${n} is "${now.name}"`
      : `Ch ${n} is blank (its input moved to Ch ${channels.find((c) => c.fromChannel === n)?.channel})`
    draft.warnings.push(
      `USB ${send.usb} recorded ${send.carries}; now ${after}: a multitrack on USB ${send.usb} records that instead.`,
    )
  }
  draft.warnings.push(
    `Re-patched: ${moved.map((c) => `${c.name} Ch ${c.fromChannel} → ${c.channel}`).join(', ')}. The default mix, scene and song mixes and recordings that name channels by number still name the old ones: update them in Mixing.`,
  )
}
