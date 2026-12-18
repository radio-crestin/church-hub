import { CARD_ROUTING_BLOCKS, pad2 } from '@church-hub/mixer-osc'

import { xairInsrcAddress } from './xairInsrcAddress'
import { xairReturnAddress } from './xairReturnAddress'
import { xairReturnSourceAddress } from './xairReturnSourceAddress'
import { xairStripNameAddress } from './xairStripNameAddress'
import { XAIR_USB_RETURN_STRIPS } from './xairUsbReturnStrips'
import type { RoutingKind } from '../types'

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/**
 * Every address the Host FX planner reads. X Air: the USB sends (source,
 * tap), each strip's USB return (switch, source), the input patch and the
 * names; for a send to an FX return, what says whether FX N's return is in
 * use. X32: the card and input routing, the channel names and the output
 * sources (P16, XLR, aux) a bus reaches the card through.
 */
export function routingAddresses(kind: RoutingKind, fxReturn?: number): string[] {
  if (kind === 'xair') {
    const fx =
      fxReturn === undefined
        ? []
        : [
            `/fx/${fxReturn}/type`,
            `/fxsend/${fxReturn}/config/name`,
            `/rtn/${fxReturn}/mix/on`,
            `/rtn/${fxReturn}/mix/fader`,
            ...range(10).map((i) => `/rtn/${fxReturn}/mix/${pad2(i)}/level`),
            ...range(16).map(
              (i) => `/ch/${pad2(i)}/mix/${pad2(6 + fxReturn)}/level`,
            ),
          ]
    return [
      ...range(18).flatMap((u) => [
        `/routing/usb/${pad2(u)}/src`,
        `/routing/usb/${pad2(u)}/pos`,
      ]),
      ...XAIR_USB_RETURN_STRIPS.map(xairReturnAddress),
      ...XAIR_USB_RETURN_STRIPS.map(xairReturnSourceAddress),
      ...range(16).map(xairInsrcAddress),
      ...XAIR_USB_RETURN_STRIPS.map(xairStripNameAddress),
      ...fx,
    ]
  }
  return [
    '/config/routing/routswitch',
    ...['CARD', 'IN', 'PLAY'].flatMap((set) =>
      CARD_ROUTING_BLOCKS.map((block) => `/config/routing/${set}/${block}`),
    ),
    ...range(32).map((i) => `/ch/${pad2(i)}/config/name`),
    ...range(16).map((i) => `/outputs/p16/${pad2(i)}/src`),
    ...range(16).map((i) => `/outputs/main/${pad2(i)}/src`),
    ...range(6).map((i) => `/outputs/aux/${pad2(i)}/src`),
  ]
}
