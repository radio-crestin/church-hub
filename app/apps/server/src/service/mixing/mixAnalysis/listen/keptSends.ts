import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { claimedXairSends } from '../../hostfx/plan/claimedXairSends'
import type { SlotClaim } from '../../hostfx/types'
import { blockChannels } from '../../routing/blockChannels'
import type { RoutingSnapshot } from '../../routing/types'
import { usbSendAddresses } from '../../routing/usbSendAddresses'
import type { UsbSend } from '../types'

/** What a program that opens the console's sound card by itself takes first (OBS, a DAW): its first pair. */
const FIRST_PAIR = [1, 2]

/**
 * The USB sends a listen never changes, because something on this computer may play what they carry: the ones Church
 * Hub's own parts hold (`claims`: Host FX, monitors, the solo loop, the virtual mixer, a recording, a playback), the
 * card's first pair, any that carries a mix (what a livestream takes), and, while a service is live, any with a named
 * channel on it.
 */
export function keptSends(
  snapshot: RoutingSnapshot,
  sends: UsbSend[],
  claims: SlotClaim[],
  names: Record<string, string>,
  live: boolean,
): Set<number> {
  const kept = new Set([
    ...FIRST_PAIR,
    ...claims.flatMap((claim) => claim.engine.inputs),
  ])
  for (const send of sends) {
    const named = send.channel !== undefined && names[String(send.channel)]
    if (send.point === 'mix' || (live && named)) kept.add(send.usb)
  }
  if (snapshot.kind === 'xair') {
    for (const usb of claimedXairSends({ otherSlots: claims }).keys())
      kept.add(usb)
    return kept
  }
  const claimed = new Set(claims.flatMap((c) => Object.keys(c.requires)))
  if (snapshot.kind === 'wing') {
    for (const { usb } of sends) {
      if (usbSendAddresses('wing', usb).some((a) => claimed.has(a)))
        kept.add(usb)
    }
    return kept
  }
  for (const block of CARD_ROUTING_BLOCKS) {
    const address = `/config/routing/CARD/${block}`
    const inputs = /^(AN|A|B)\d/.test(String(snapshot.values[address] ?? ''))
    if (inputs && !claimed.has(address)) continue
    for (const usb of blockChannels(block)) kept.add(usb)
  }
  return kept
}
