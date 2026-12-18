import type { RoutingChange } from '../../hostfx/types'
import type { PlanText } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { guardSoloLoopWrites } from '../../soloLoop/guardSoloLoopWrites'

/**
 * Why the console's solo loop refuses a monitor's changes, once each; empty
 * without a loop. The plan shows them as conflicts, so apply is refused up
 * front instead of the change log skipping the write after the person
 * pressed Apply. The guard says them in English, for agents too.
 */
export async function soloLoopConflicts(
  changes: RoutingChange[],
): Promise<PlanText[]> {
  const verdicts = await guardSoloLoopWrites(
    changes.map(({ address, value }) => ({ address, value })),
  )
  const refusals = verdicts.flatMap((v) => (v.refusal ? [v.refusal] : []))
  return [...new Set(refusals)].map(rawText)
}
