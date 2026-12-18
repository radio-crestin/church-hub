import { randomUUID } from 'node:crypto'

import { gestureRow, keepGestureRow } from './gestures'
import { countAutomationWrites } from './guard/automationWrites'
import { type GuardedChange, guardChanges } from './guard/guardChanges'
import { soloLoopSkips } from './guard/soloLoopSkips'
import { lockParameter } from './locks/lockParameter'
import { type ChangeEntry, upsertChange } from './log/upsertChange'
import { mixValueKey } from './mixValueKey'
import type { TrackedApply, TrackedResult } from './types'
import { endOperatorMove } from './watchOperator'
import { getUserById } from '../../users/users'
import { applyMix } from '../console/applyMix'
import { normalizeMixValues } from '../console/normalizeMixValues'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'

const isGuarded = (source: TrackedApply['source']) =>
  source === 'automation' || source === 'ai'

const unguarded = (input: TrackedApply): GuardedChange[] =>
  input.changes.map((change) => ({ change, current: false, skip: null }))

/**
 * The one way Church Hub changes the console's sound. Automation's and the
 * assistant's changes are checked first (the operator's locks, the safety
 * limits): those refused are skipped. Whoever writes, a change that would
 * break the console's solo loop is skipped too, unless `confirmSoloLoop`
 * (soloLoopSkips). The rest are written through applyMix,
 * and each change, applied or skipped, is logged in one group (before →
 * after, who, why, when); then `mixing_changed` pings with `what: 'changes'`.
 * An operator's write locks what it wrote from automation. Throws as applyMix
 * does (not connected, a change the console doesn't have): nothing written,
 * nothing logged. `undoOf` (an undo's own) names the change each one undoes.
 * A drag's writes (`gesture`) reach the console at once and are logged as one
 * change, from the value before the drag to its last one. Each change is
 * named by its one name first, so a raw console name (`mix/on`, a
 * `console` address) meets the same checks and locks as its strip's own.
 */
export async function applyTracked(
  request: TrackedApply,
  undoOf: (number | null)[] = [],
): Promise<TrackedResult> {
  const input = {
    ...request,
    changes: normalizeMixValues(request.changes),
  }
  const groupId = input.groupId ?? randomUUID()
  const userId = input.userId ?? null
  const user =
    userId === null
      ? null
      : { id: userId, name: getUserById(userId)?.name ?? null }
  const guarded = isGuarded(input.source)
  const rules = guarded ? await guardChanges(input) : unguarded(input)
  const loop = await soloLoopSkips(
    input.changes,
    input.confirmSoloLoop === true,
  )
  const checked = rules.map((c, i) => ({
    ...c,
    skip: c.skip ?? loop.skips[i] ?? null,
  }))
  const allowed = checked.filter((c) => c.skip === null)
  const { applied, failed } =
    allowed.length > 0
      ? await applyMix(allowed.map((c) => c.change))
      : { applied: [], failed: null }

  /** `asked`: the change as given, before applyMix named its parameter by its one name. */
  const entry = (
    change: ChangeEntry['change'],
    asked = change,
  ): Omit<ChangeEntry, 'before' | 'after' | 'status' | 'skipReason'> => ({
    groupId,
    source: input.source,
    reason: input.reason,
    change,
    undoOf: undoOf[input.changes.indexOf(asked)] ?? null,
    user,
    agent: input.agent ?? null,
  })
  const { gesture } = input
  let gestureMoved = false
  const loggedApplied = applied.map(({ change, before, after }, i) => {
    const key = mixValueKey(change.target, change.param)
    const row = gesture ? gestureRow(gesture.id, key) : undefined
    if (row) gestureMoved = true
    const logged = upsertChange({
      ...entry(change, allowed[i]?.change),
      id: row?.id,
      groupId: row?.groupId ?? groupId,
      before: row ? row.before : before,
      after,
      status: 'applied',
      skipReason: null,
    })
    if (gesture) {
      keepGestureRow(gesture.id, key, logged, gesture.end)
    }
    return logged
  })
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
  // A drag's moves rewrite its one change: the log pings when it begins and ends.
  const quietMove = gestureMoved && !gesture?.end && loggedSkipped.length === 0
  if (loggedApplied.length + loggedSkipped.length > 0 && !quietMove) {
    emitMixingEvent({ type: 'changes' })
  }
  return {
    groupId,
    applied: loggedApplied,
    skipped: loggedSkipped,
    failed,
    ...(loop.notes && { soloLoop: loop.notes }),
  }
}
