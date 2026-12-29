import { blockOf } from './blockOf'
import type { RoutingKind } from './types'
import { wingAddress } from './wing/wingRoutingAddresses'
import { xairAddress } from './xairAddresses'

/** Where a console says what a USB send carries: an X Air's source and tap, a WING's group and number, an X32's card block. */
export function usbSendAddresses(kind: RoutingKind, usb: number): string[] {
  switch (kind) {
    case 'xair':
      return [xairAddress.sendSource(usb), xairAddress.sendTap(usb)]
    case 'wing':
      return Object.values(wingAddress.send(usb))
    case 'x32':
      return [`/config/routing/CARD/${blockOf(usb)}`]
  }
}
