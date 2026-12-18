import { compactList } from '../../routing/compactList'
import type { EngineMapping, SlotClaim } from '../types'

/** What another saved slot needs set differently, or USB returns it already plays into. */
export function conflictsWith(
  requires: Record<string, string | number>,
  engine: EngineMapping,
  others: SlotClaim[],
): string[] {
  const conflicts: string[] = []
  for (const other of others) {
    for (const [address, value] of Object.entries(requires)) {
      const theirs = other.requires[address]
      if (theirs !== undefined && String(theirs) !== String(value)) {
        conflicts.push(
          `${address}: slot "${other.name}" needs ${theirs}, this one ${value}.`,
        )
      }
    }
    const shared = engine.outputs.filter((c) =>
      other.engine.outputs.includes(c),
    )
    if (shared.length) {
      conflicts.push(
        `Slot "${other.name}" already plays into USB return ${compactList(shared)}.`,
      )
    }
  }
  return conflicts
}
