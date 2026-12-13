import { randomUUID } from 'node:crypto'

import { upsertChange } from './log/upsertChange'
import type { MixChange, TrackedApply, TrackedResult } from './types'
import { getUserById } from '../../users/users'
import { applyMix } from '../console/applyMix'
import { emitMixingEvent } from '../mixingEvents'

/**
 * The one way Church Hub changes the console's sound: writes the changes
 * through applyMix and logs each (before → after, who, why, when) in one
 * group, then pings `mixing_changed` with `what: 'changes'`. Throws as
 * applyMix does (not connected, a change the console doesn't have): nothing
 * written, nothing logged.
 */
export async function applyTracked(
  input: TrackedApply,
): Promise<TrackedResult> {
  const groupId = input.groupId ?? randomUUID()
  const userId = input.userId ?? null
  const userName = userId === null ? null : (getUserById(userId)?.name ?? null)
  const { applied, failed } = await applyMix(input.changes)
  const logged: MixChange[] = applied.map(({ change, before, after }) =>
    upsertChange({
      groupId,
      source: input.source,
      reason: input.reason,
      change,
      before,
      after,
      status: 'applied',
      skipReason: null,
      undoOf: null,
      userId,
      userName,
    }),
  )
  if (logged.length > 0) emitMixingEvent({ type: 'changes' })
  return { groupId, applied: logged, skipped: [], failed }
}
