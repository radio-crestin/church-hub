import { pad2, type XairPatch } from '@church-hub/mixer-osc'

import type { SendCarries } from './sendCarries'
import { xairPatchOf } from './xairPatchOf'
import { xairSendAddress } from './xairSendAddress'
import { xairSendCarries } from './xairSendCarries'
import type { RoutingSnapshot } from '../types'

/** The send `usb` of a snapshot, through its own patch and return switches. */
export function xairSendOf(
  snapshot: RoutingSnapshot,
  usb: number,
  patch: XairPatch = xairPatchOf(snapshot),
): SendCarries {
  return xairSendCarries(
    snapshot.values[xairSendAddress(snapshot, usb)],
    snapshot.values[`/routing/usb/${pad2(usb)}/pos`],
    patch,
    snapshot,
  )
}
