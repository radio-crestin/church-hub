import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import type { RoutingKind } from './types'
import { USB_CHANNELS } from './usbChannels'
import { wingRoutingAddresses } from './wing/wingRoutingAddresses'
import { xairAddress } from './xairAddresses'
import { XAIR_USB_RETURN_STRIPS } from './xairStrips'

/**
 * What a routing snapshot holds. X Air: each USB send's source and tap, each strip's USB return and its source, the
 * input patch (so a send at AIN can be told in channels) and the names. X32: the card, input and play blocks.
 */
export function routingAddresses(kind: RoutingKind): string[] {
  if (kind === 'xair') {
    const usbs = Array.from({ length: USB_CHANNELS.xair }, (_, i) => i + 1)
    const channels = Array.from({ length: 16 }, (_, i) => i + 1)
    return [
      ...usbs.flatMap((usb) => [
        xairAddress.sendSource(usb),
        xairAddress.sendTap(usb),
      ]),
      ...XAIR_USB_RETURN_STRIPS.map(xairAddress.returnSwitch),
      ...XAIR_USB_RETURN_STRIPS.map(xairAddress.returnSource),
      ...channels.map(xairAddress.insrc),
      ...XAIR_USB_RETURN_STRIPS.map(xairAddress.name),
    ]
  }
  if (kind === 'wing') return wingRoutingAddresses()
  return [
    '/config/routing/routswitch',
    ...['CARD', 'IN', 'PLAY'].flatMap((set) =>
      CARD_ROUTING_BLOCKS.map((block) => `/config/routing/${set}/${block}`),
    ),
  ]
}
