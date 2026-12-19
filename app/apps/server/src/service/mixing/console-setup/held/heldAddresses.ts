import type { ConsoleHolder } from './consoleHolders'
import type { PlanText } from '../../planText/planText'

/** The console parameters the holders need kept (each needs its value to work): address → who holds it, in words. */
export function heldAddresses(holders: ConsoleHolder[]): Map<string, PlanText> {
  const held = new Map<string, PlanText>()
  for (const { holder, requires } of holders)
    for (const address of Object.keys(requires)) held.set(address, holder)
  return held
}
