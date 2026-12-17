import { applyTracked } from './applyTracked'
import { inConsoleTurn } from './consoleTurn'
import { netChanges } from './log/netChanges'
import type { TrackedResult } from './types'
import type { MixWriter } from '../tools/types'
import type { MixValue } from '../types'

/** The reason a return to a moment is logged with: the app shows "Back to <time>". */
export const MOMENT_REASON = 'moment:'

/**
 * Puts every parameter changed since `at` back where it was then, as one
 * change group (undo it as one); a locator's "Back to here". Changes whose
 * value before wasn't known stay. Null when nothing changed since, or nothing logged (every value already back).
 */
export async function restoreMoment(
  at: number,
  writer: MixWriter,
): Promise<TrackedResult | null> {
  return inConsoleTurn(async () => {
    const changes: MixValue[] = netChanges({ since: at })
      .filter((entry) => entry.before !== null)
      .map((entry) => ({
        target: entry.target,
        param: entry.param,
        value: entry.before!,
      }))
    if (changes.length === 0) return null
    const result = await applyTracked({
      changes,
      source: writer.source,
      reason: `${MOMENT_REASON}${at}`,
      userId: writer.userId,
    })
    const logged = result.applied.length + result.skipped.length > 0
    return logged || result.failed ? result : null
  })
}
