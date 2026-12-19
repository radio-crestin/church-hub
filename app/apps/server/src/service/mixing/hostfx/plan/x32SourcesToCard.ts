import { PlanBuilder } from './PlanBuilder'
import { type CardSource, x32SourceToCard } from './x32SourceToCard'
import type { PlanText } from '../../planText/planText'
import type { RoutingSnapshot } from '../../routing/types'
import type { SlotClaim } from '../types'

export interface CardSourcesPlan {
  usbChannels: number[]
  changes: PlanBuilder['changes']
  requires: PlanBuilder['requires']
  notes: PlanText[]
  warnings: PlanText[]
}

const unique = (lines: PlanText[]) => [
  ...new Map(lines.map((line) => [JSON.stringify(line), line])).values(),
]

/**
 * Each source onto the X32 card in turn (x32SourceToCard), each on the
 * routing as the one before left it and around what the ones before took, so
 * Main R takes the output next to Main L instead of the same one. `from`
 * stays what the console has now. `alsoWant`: what else a step sets on the
 * output it chose (a capture's tap), in that step.
 */
export function x32SourcesToCard(
  snapshot: RoutingSnapshot,
  sources: CardSource[],
  usbSend: number | undefined,
  others: SlotClaim[],
  undoBy: PlanText,
  alsoWant?: (step: PlanBuilder, source: CardSource) => void,
): CardSourcesPlan {
  const merged = new PlanBuilder(snapshot)
  const usbChannels: number[] = []
  let values = { ...snapshot.values }
  for (const [i, source] of sources.entries()) {
    const step = new PlanBuilder({ ...snapshot, values })
    const earlier: SlotClaim = {
      slotId: 'this-plan',
      name: 'this plan',
      requires: { ...merged.requires },
      engine: { inputs: [], outputs: [], passthrough: [] },
    }
    usbChannels.push(
      x32SourceToCard(
        step,
        source,
        usbSend === undefined ? undefined : usbSend + i,
        [],
        [...others, earlier],
        undoBy,
      ),
    )
    alsoWant?.(step, source)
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
