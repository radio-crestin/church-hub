import type { RoutingSnapshot } from '../../routing/types'
import { USB_CHANNELS } from '../../routing/usbChannels'
import { xairAddress } from '../../routing/xairAddresses'
import { xairPatchOf } from '../../routing/xairPatchOf'
import { xairSendOf } from '../../routing/xairSendOf'

/** The X Air USB send carrying `source` now (highest first), and what keeps it there. */
export function xairCarrying(
  snapshot: RoutingSnapshot,
  source: number,
): { usb: number; requires: Record<string, number> } | null {
  const patch = xairPatchOf(snapshot)
  for (let usb = USB_CHANNELS.xair; usb >= 1; usb--) {
    const carries = xairSendOf(snapshot, usb, patch)
    if (carries.kind === 'mix' && carries.src === source) {
      return { usb, requires: { [xairAddress.sendSource(usb)]: source } }
    }
  }
  return null
}
