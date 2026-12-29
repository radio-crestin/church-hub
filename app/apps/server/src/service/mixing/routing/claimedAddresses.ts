import { pad2 } from '@church-hub/mixer-osc'

import type { RoutingKind } from './types'
import { usbSendAddresses } from './usbSendAddresses'
import { holderText } from '../hostfx/plan/holderText'
import type { SlotClaim } from '../hostfx/types'
import type { PlanText } from '../planText/planText'

/**
 * Every address another holder keeps, and who in words: what it requires, and the USB sends its engine reads (usbSendAddresses). A routing plan leaves them as they are.
 */
export function claimedAddresses(
  claims: SlotClaim[],
  kind: RoutingKind,
): Map<string, PlanText> {
  const held = new Map<string, PlanText>()
  for (const claim of claims) {
    const who = holderText(claim)
    for (const address of Object.keys(claim.requires)) held.set(address, who)
    const sends = new Set(claim.engine.inputs)
    if (kind === 'xair') {
      for (let usb = 1; usb <= 18; usb++) {
        const base = `/routing/usb/${pad2(usb)}`
        if ([`${base}/src`, `${base}/pos`].some((a) => a in claim.requires))
          sends.add(usb)
      }
    }
    for (const usb of sends) {
      for (const address of usbSendAddresses(kind, usb)) held.set(address, who)
    }
  }
  return held
}
