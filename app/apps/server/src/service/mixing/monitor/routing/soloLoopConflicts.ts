import type { RoutingChange } from '../../hostfx/types'
import type { PlanText } from '../../planText/planText'
import { guardSoloLoopWrites } from '../../soloLoop/guardSoloLoopWrites'

/**
 * Why the console's solo loop refuses a monitor's changes, once each; empty
 * without a loop. The plan shows them as conflicts, so apply is refused up
 * front instead of the change log skipping the write after the person
 * pressed Apply. Said in the person's language (the guard's English is for agents and the change log).
 */
export async function soloLoopConflicts(
  changes: RoutingChange[],
): Promise<PlanText[]> {
  const verdicts = await guardSoloLoopWrites(
    changes.map(({ address, value }) => ({ address, value })),
  )
  const conflicts = new Map(
    verdicts.flatMap((v) =>
      v.conflict ? [[JSON.stringify(v.conflict), v.conflict] as const] : [],
    ),
  )
  return [...conflicts.values()]
}
