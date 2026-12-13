import { randomUUID } from 'node:crypto'

import { countAutomationWrites } from './guard/automationWrites'
import { type GuardedChange, guardChanges } from './guard/guardChanges'
import { lockParameter } from './locks/lockParameter'
import { type ChangeEntry, upsertChange } from './log/upsertChange'
import { mixValueKey } from './mixValueKey'
import type { TrackedApply, TrackedResult } from './types'
import { endOperatorMove } from './watchOperator'
import { getUserById } from '../../users/users'
import { applyMix } from '../console/applyMix'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'

const isGuarded = (source: TrackedApply['source']) =>
  source === 'automation' || source === 'ai'

const unguarded = (input: TrackedApply): GuardedChange[] =>
  input.changes.map((change) => ({ change, current: false, skip: null }))

/**
 * The one way Church Hub changes the console's sound. Automation's and the
 * assistant's changes are checked first (the operator's locks, the safety
 * limits): those refused are skipped. The rest are written through applyMix,
 * and each change, applied or skipped, is logged in one group (before →
 * after, who, why, when); then `mixing_changed` pings with `what: 'changes'`.
 * An operator's write locks what it wrote from automation. Throws as applyMix
 * does (not connected, a change the console doesn't have): nothing written,
 * nothing logged. `undoOf` (an undo's own) names the change each one undoes.
 */
export async function applyTracked(
  input: TrackedApply,
  undoOf: (number | null)[] = [],
): Promise<TrackedResult> {
  const groupId = input.groupId ?? randomUUID()
  const userId = input.userId ?? null
  const user =
    userId === null
      ? null
      : { id: userId, name: getUserById(userId)?.name ?? null }
  const guarded = isGuarded(input.source)
  const checked = guarded ? await guardChanges(input) : unguarded(input)
  const allowed = checked.filter((c) => c.skip === null)
  const { applied, failed } =
    allowed.length > 0
      ? await applyMix(allowed.map((c) => c.change))
      : { applied: [], failed: null }

  const entry = (
    change: ChangeEntry['change'],
  ): Omit<ChangeEntry, 'before' | 'after' | 'status' | 'skipReason'> => ({
    groupId,
    source: input.source,
    reason: input.reason,
    change,
    undoOf: undoOf[input.changes.indexOf(change)] ?? null,
    user,
  })
  const loggedApplied = applied.map(({ change, before, after }) =>
    upsertChange({
      ...entry(change),
      before,
      after,
      status: 'applied',
      skipReason: null,
    }),
  )
  const loggedSkipped = checked
    .filter((c) => c.skip !== null)
    .map(({ change, current, skip }) =>
      upsertChange({
        ...entry(change),
        before: current,
        after: null,
        status: 'skipped',
        skipReason: skip,
      }),
    )
  if (loggedSkipped.length > 0) {
    mixingLogger.info('Skipped mix changes', {
      source: input.source,
      skipped: loggedSkipped.map((c) => [c.change, c.skipReason]),
    })
  }

  const keys = applied.map(({ change }) =>
    mixValueKey(change.target, change.param),
  )
  for (const key of keys) endOperatorMove(key)
  if (input.source === 'operator') {
    for (const { change } of applied) lockParameter(change.target, change.param)
  }
  if (guarded) countAutomationWrites(keys, input.source === 'ai')
  if (loggedApplied.length + loggedSkipped.length > 0) {
    emitMixingEvent({ type: 'changes' })
  }
  return { groupId, applied: loggedApplied, skipped: loggedSkipped, failed }
}
