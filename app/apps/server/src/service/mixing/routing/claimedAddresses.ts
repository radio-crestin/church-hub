import { pad2 } from '@church-hub/mixer-osc'

import { blockOf } from './blockOf'
import type { RoutingKind } from './types'
import { xairAddress } from './xairAddresses'
import { holderText } from '../hostfx/plan/holderText'
import type { SlotClaim } from '../hostfx/types'
import type { PlanText } from '../planText/planText'

/**
 * Every address another holder keeps, and who in words: what it requires, and the USB sends its engine reads (on an
 * X Air the send's source and tap, on an X32 its card block). A routing plan leaves them as they are.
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
      if (kind === 'xair') {
        held.set(xairAddress.sendSource(usb), who)
        held.set(xairAddress.sendTap(usb), who)
      } else {
        held.set(`/config/routing/CARD/${blockOf(usb)}`, who)
      }
    }
  }
  return held
}
