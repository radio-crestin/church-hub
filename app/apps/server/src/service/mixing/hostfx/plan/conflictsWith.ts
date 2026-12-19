import { holderText } from './holderText'
import { type PlanText, text } from '../../planText/planText'
import { compactList } from '../../routing/compactList'
import type { EngineMapping, SlotClaim } from '../types'

/** What another holder (a saved slot, a monitor) needs set differently, or USB returns it already plays into. */
export function conflictsWith(
  requires: Record<string, string | number>,
  engine: EngineMapping,
  others: SlotClaim[],
): PlanText[] {
  const conflicts: PlanText[] = []
  for (const other of others) {
    const holder = holderText(other)
    for (const [address, value] of Object.entries(requires)) {
      const theirs = other.requires[address]
      if (theirs !== undefined && String(theirs) !== String(value)) {
        conflicts.push(
          text('conflict.needsOther', { address, holder, theirs, value }),
        )
      }
    }
    const shared = engine.outputs.filter((c) =>
      other.engine.outputs.includes(c),
    )
    if (shared.length) {
      conflicts.push(
        text('conflict.playsInto', { holder, list: compactList(shared) }),
      )
    }
  }
  return conflicts
}
