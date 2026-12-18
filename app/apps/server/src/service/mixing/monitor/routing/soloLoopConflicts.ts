import type { RoutingChange } from '../../hostfx/types'
import { guardSoloLoopWrites } from '../../soloLoop/guardSoloLoopWrites'

/**
 * Why the console's solo loop refuses a monitor's changes (the USB send it
 * is heard on would move), once each; empty without a loop. The plan shows
 * them as conflicts, so apply is refused up front instead of the change log
 * skipping the write after the person pressed Apply.
 */
export async function soloLoopConflicts(
  changes: RoutingChange[],
): Promise<string[]> {
  const verdicts = await guardSoloLoopWrites(
    changes.map(({ address, value }) => ({ address, value })),
  )
  return [...new Set(verdicts.flatMap((v) => (v.refusal ? [v.refusal] : [])))]
}
