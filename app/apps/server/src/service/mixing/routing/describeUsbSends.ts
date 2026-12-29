import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { describeSendCarries } from './describeSendCarries'
import type { RoutingSnapshot, UsbSendRow } from './types'
import { USB_CHANNELS } from './usbChannels'
import { wingAddress } from './wing/wingRoutingAddresses'
import { wingSendCarries } from './wing/wingSendCarries'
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
  if (snapshot.kind === 'wing') {
    return Array.from({ length: USB_CHANNELS.wing }, (_, i) => {
      const { source, input, channels } = wingSendCarries(snapshot, i + 1)
      const names = channels.map((ch) => {
        const name = snapshot.values[wingAddress.name(ch)]
        return name ? `Ch ${ch} '${name}'` : `Ch ${ch}`
      })
      return {
        output: `USB ${i + 1}`,
        source: source
          ? [input, ...(names.length ? [names.join(', ')] : [])].join(' → ')
          : 'OFF',
      }
    })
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
