import type { PlannedRouting } from './planXairMonitor'
import { PlanBuilder } from '../../hostfx/plan/PlanBuilder'
import { x32SourceToCard } from '../../hostfx/plan/x32SourceToCard'
import type { SlotClaim } from '../../hostfx/types'
import { type PlanText, text } from '../../planText/planText'
import type { RoutingSnapshot } from '../../routing/types'
import type { MixSource } from '../types'

const unique = (lines: PlanText[]) => [
  ...new Map(lines.map((line) => [JSON.stringify(line), line])).values(),
]

/**
 * Each source onto the X32 card in turn (x32SourceToCard, shared with Host
 * FX sends), each on the routing as the one before left it, so Main R takes
 * the output next to Main L. `from` stays what the console has now.
 */
export function planX32Monitor(
  snapshot: RoutingSnapshot,
  sources: MixSource[],
  usbSend: number | undefined,
  others: SlotClaim[],
): PlannedRouting {
  const merged = new PlanBuilder(snapshot)
  const usbChannels: number[] = []
  let values = { ...snapshot.values }
  for (const [i, source] of sources.entries()) {
    const step = new PlanBuilder({ ...snapshot, values })
    usbChannels.push(
      x32SourceToCard(
        step,
        source,
        usbSend === undefined ? undefined : usbSend + i,
        [],
        others,
        text('undo.releaseMonitor'),
      ),
    )
    for (const change of step.changes) {
      merged.want(change.address, change.value, change.purpose, true, {
        ...(change.fromText !== undefined && { from: change.fromText }),
        ...(change.valueText !== undefined && { value: change.valueText }),
      })
    }
    Object.assign(merged.requires, step.requires)
    merged.notes.push(...step.notes)
    merged.warnings.push(...step.warnings)
    values = {
      ...values,
      ...Object.fromEntries(step.changes.map((c) => [c.address, c.value])),
    }
  }
  return {
    usbChannels,
    changes: merged.changes,
    requires: merged.requires,
    notes: unique(merged.notes),
    warnings: unique(merged.warnings),
  }
}
