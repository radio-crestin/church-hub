import { connectedSession } from './consoleConnection'
import { resolveMixValue } from './resolveMixValue'
import type { MixValue } from '../types'

/**
 * The changes with each parameter by its one name (`main` `on`, not
 * `mix/on` or `console:/main/st/mix/on`), so the safety checks and the locks
 * see what will really be written. Throws as applyMix does: not connected, a
 * parameter the console doesn't have.
 */
export function normalizeMixValues(changes: MixValue[]): MixValue[] {
  if (changes.length === 0) return changes
  const { kind } = connectedSession().address
  return changes.map((change) => resolveMixValue(kind, change).change)
}
