import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { describeSendCarries } from './describeSendCarries'
import type { RoutingSnapshot, UsbSendRow } from './types'
import { USB_CHANNELS } from './usbChannels'
import { xairAddress } from './xairAddresses'
import { xairNamesOf } from './xairNamesOf'
import { xairPatchOf } from './xairPatchOf'
import { xairSendCarries } from './xairSendCarries'

/** The USB sends as a table: what goes to the computer on each USB channel (X32: each card block). */
export function describeUsbSends(snapshot: RoutingSnapshot): UsbSendRow[] {
  if (snapshot.kind === 'x32') {
    return CARD_ROUTING_BLOCKS.map((block) => ({
      output: `Card ${block}`,
      source: String(
        snapshot.values[`/config/routing/CARD/${block}`] ?? 'unknown',
      ),
    }))
  }
  const patch = xairPatchOf(snapshot)
  const names = xairNamesOf(snapshot)
  return Array.from({ length: USB_CHANNELS.xair }, (_, i) => {
    const usb = i + 1
    const src = snapshot.values[xairAddress.sendSource(usb)]
    const pos = snapshot.values[xairAddress.sendTap(usb)]
    return {
      output: `USB ${usb}`,
      source: describeSendCarries(
        xairSendCarries(src, pos, patch, snapshot),
        names,
      ),
      ...(pos !== undefined && { tap: String(pos) }),
    }
  })
}
