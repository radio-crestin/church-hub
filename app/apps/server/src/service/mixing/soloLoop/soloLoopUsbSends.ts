import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { soloLoopChannels } from './soloLoopChannels'
import type { SoloLoop } from './types'
import { blockChannels } from '../routing/blockChannels'
import { blockOf } from '../routing/blockOf'
import { channelsCarried } from '../routing/channelsCarried'
import type { RoutingSnapshot } from '../routing/types'
import { USB_CHANNELS } from '../routing/usbChannels'
import { wingSendCarries } from '../routing/wing/wingSendCarries'
import { x32InputSet } from '../routing/x32InputSet'
import { xairPatchOf } from '../routing/xairPatchOf'
import { xairSendOf } from '../routing/xairSendOf'

/**
 * X32: an input block takes a source block of 8 (IN/9-16 = "AN9-16"), and a card block carries one of the same
 * source blocks in the same order, so the card output with the channel's offset carries it. Nothing does while the
 * block plays the card itself.
 */
function x32LoopSends(snapshot: RoutingSnapshot, channels: number[]): number[] {
  const set = x32InputSet(snapshot)
  const sends = new Set<number>()
  for (const channel of channels) {
    const block = blockOf(channel)
    const source = String(
      snapshot.values[`/config/routing/${set}/${block}`] ?? `AN${block}`,
    )
    if (source.startsWith('CARD')) continue
    const offset = channel - (blockChannels(block)[0] as number)
    for (const card of CARD_ROUTING_BLOCKS) {
      if (String(snapshot.values[`/config/routing/CARD/${card}`]) !== source) {
        continue
      }
      sends.add((blockChannels(card)[0] as number) + offset)
    }
  }
  return [...sends].sort((a, b) => a - b)
}

/** The USB sends that carry a loop channel, through the patch and the taps: what Listen records. */
export function soloLoopUsbSends(
  snapshot: RoutingSnapshot,
  loop: SoloLoop | undefined,
): number[] {
  const channels = soloLoopChannels(loop)
  if (channels.length === 0) return []
  if (snapshot.kind === 'x32') return x32LoopSends(snapshot, channels)
  if (snapshot.kind === 'wing') {
    return Array.from({ length: USB_CHANNELS.wing }, (_, i) => i + 1).filter(
      (usb) =>
        wingSendCarries(snapshot, usb).channels.some((ch) =>
          channels.includes(ch),
        ),
    )
  }
  const patch = xairPatchOf(snapshot)
  return Array.from({ length: USB_CHANNELS.xair }, (_, i) => i + 1).filter(
    (usb) =>
      channelsCarried(xairSendOf(snapshot, usb, patch)).some((ch) =>
        channels.includes(ch),
      ),
  )
}
