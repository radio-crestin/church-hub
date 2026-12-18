import { holderText } from './holderText'
import type { PlanBuilder } from './PlanBuilder'
import { type PlanText, text } from '../../planText/planText'
import { stripText } from '../../planText/stripText'
import { usbText } from '../../planText/usbText'
import { xairAddress } from '../../routing/xairAddresses'
import { xairPlaysUsb } from '../../routing/xairPlaysUsb'
import { XAIR_USB_RETURN_STRIPS } from '../../routing/xairStrips'
import type { EngineMapping, PlanContext } from '../types'

/** Another X Air strip that hears the slot's USB returns for another holder: the effect would play into it too. */
export function listenerConflicts(
  plan: PlanBuilder,
  engine: EngineMapping,
  context: PlanContext,
): PlanText[] {
  if (plan.snapshot.kind !== 'xair' || engine.outputs.length === 0) return []
  const conflicts: PlanText[] = []
  for (const strip of XAIR_USB_RETURN_STRIPS) {
    const address = xairAddress.returnSwitch(strip)
    if (address in plan.requires || plan.snapshot.values[address] !== 'ON')
      continue
    const plays = xairPlaysUsb(plan.snapshot, strip)
    if (!plays.some((u) => engine.outputs.includes(u))) continue
    const claim = (context.otherSlots ?? []).find(
      (s) => s.requires[address] === 'ON',
    )
    if (claim) {
      conflicts.push(
        text('conflict.listener', {
          strip: stripText('xair', strip),
          usb: usbText(plays),
          holder: holderText(claim),
        }),
      )
    }
  }
  return conflicts
}
