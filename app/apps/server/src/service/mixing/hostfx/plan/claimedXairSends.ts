import { pad2 } from '@church-hub/mixer-osc'

import type { PlanContext } from '../types'

/** X Air USB sends the console's other slots hold (their engine inputs and the send addresses they require): usb → who. */
export function claimedXairSends(context: PlanContext): Map<number, string> {
  const claimed = new Map<number, string>()
  for (const slot of context.otherSlots ?? []) {
    const who = `host FX slot "${slot.name}"`
    for (const usb of slot.engine.inputs) claimed.set(usb, who)
    for (let usb = 1; usb <= 18; usb++) {
      const base = `/routing/usb/${pad2(usb)}`
      if ([base, `${base}/src`, `${base}/pos`].some((a) => a in slot.requires))
        claimed.set(usb, who)
    }
  }
  return claimed
}
