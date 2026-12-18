import type { XairPatch } from '@church-hub/mixer-osc'

import type { RoutingSnapshot, SendCarries } from './types'
import { xairAddress } from './xairAddresses'
import { xairPatchOf } from './xairPatchOf'
import { xairSendCarries } from './xairSendCarries'

/** What X Air USB send `usb` carries, through the snapshot's own patch and return switches. */
export function xairSendOf(
  snapshot: RoutingSnapshot,
  usb: number,
  patch: XairPatch = xairPatchOf(snapshot),
): SendCarries {
  return xairSendCarries(
    snapshot.values[xairAddress.sendSource(usb)],
    snapshot.values[xairAddress.sendTap(usb)],
    patch,
    snapshot,
  )
}
