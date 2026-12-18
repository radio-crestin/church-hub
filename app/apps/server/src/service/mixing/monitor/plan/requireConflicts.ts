import { valueText } from '../../hostfx/plan/valueText'
import type { SlotClaim } from '../../hostfx/types'
import type { RoutingKind } from '../../routing/types'

/** What another holder (a Host FX slot, another monitor) needs set differently from `requires`. */
export function requireConflicts(
  kind: RoutingKind,
  requires: Record<string, string | number>,
  others: SlotClaim[],
): string[] {
  const text = (address: string, value: string | number) =>
    valueText(kind, address, value) ?? String(value)
  return others.flatMap((other) =>
    Object.entries(requires).flatMap(([address, value]) => {
      const theirs = other.requires[address]
      return theirs === undefined || String(theirs) === String(value)
        ? []
        : [
            `${address}: ${other.name} needs ${text(address, theirs)}, this monitor ${text(address, value)}.`,
          ]
    }),
  )
}
