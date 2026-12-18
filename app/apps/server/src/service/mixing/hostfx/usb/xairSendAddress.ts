import { pad2 } from '@church-hub/mixer-osc'

import type { RoutingSnapshot } from '../types'

/** The address the X Air's USB send source answers on: firmware differs (`/src` or the node itself). */
export function xairSendAddress(snapshot: RoutingSnapshot, usb: number): string {
  const base = `/routing/usb/${pad2(usb)}`
  return `${base}/src` in snapshot.values || !(base in snapshot.values)
    ? `${base}/src`
    : base
}
