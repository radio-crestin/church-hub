import { pad2 } from '@church-hub/mixer-osc'

import { holderText } from './holderText'
import type { PlanText } from '../../planText/planText'
import type { PlanContext } from '../types'

/** X Air USB sends the console's other holders keep (their engine inputs and the send addresses they require): usb → who, in words. */
export function claimedXairSends(context: PlanContext): Map<number, PlanText> {
  const claimed = new Map<number, PlanText>()
  for (const claim of context.otherSlots ?? []) {
    const who = holderText(claim)
    for (const usb of claim.engine.inputs) claimed.set(usb, who)
    for (let usb = 1; usb <= 18; usb++) {
      const base = `/routing/usb/${pad2(usb)}`
      if ([base, `${base}/src`, `${base}/pos`].some((a) => a in claim.requires))
        claimed.set(usb, who)
    }
  }
  return claimed
}
