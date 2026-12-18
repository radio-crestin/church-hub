import type { PlanBuilder } from './PlanBuilder'
import { capitalized } from './stripNames'
import { xairAddress } from '../../routing/xairAddresses'
import { xairPlaysUsb } from '../../routing/xairPlaysUsb'
import { xairStripLabel } from '../../routing/xairStripLabel'
import { XAIR_USB_RETURN_STRIPS } from '../../routing/xairStrips'
import type { EngineMapping, PlanContext } from '../types'

/** Another X Air strip that hears the slot's USB returns for another slot: the effect would play into it too. */
export function listenerConflicts(
  plan: PlanBuilder,
  engine: EngineMapping,
  context: PlanContext,
): string[] {
  if (plan.snapshot.kind !== 'xair' || engine.outputs.length === 0) return []
  const conflicts: string[] = []
  for (const strip of XAIR_USB_RETURN_STRIPS) {
    const address = xairAddress.returnSwitch(strip)
    if (address in plan.requires || plan.snapshot.values[address] !== 'ON')
      continue
    const plays = xairPlaysUsb(plan.snapshot, strip)
    if (!plays.some((u) => engine.outputs.includes(u))) continue
    const slot = (context.otherSlots ?? []).find(
      (s) => s.requires[address] === 'ON',
    )
    if (slot) {
      conflicts.push(
        `${capitalized(xairStripLabel(strip))} plays USB ${plays.join('-')} for "${slot.name}": the effect would play into it too.`,
      )
    }
  }
  return conflicts
}
