import type { BroadcastApply, BroadcastValue, BroadcastWrite } from './types'
import { getDatabase } from '../../../../db'
import { getUserById } from '../../../users/users'
import { gestureRow, keepGestureRow } from '../../changes/gestures'
import { deleteChange } from '../../changes/log/deleteChange'
import { type ChangeEntry, upsertChange } from '../../changes/log/upsertChange'
import { mixValueKey } from '../../changes/mixValueKey'
import type { MixChange, SkipReason } from '../../changes/types'
import { sameMixValue } from '../../changes/undo/sameMixValue'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import type { MixParamValue } from '../../types'

export interface BroadcastLog {
  input: BroadcastApply
  groupId: string
  writes: BroadcastWrite[]
  skipped: {
    change: BroadcastValue
    before: MixParamValue | null
    skip: SkipReason
  }[]
  /** The change each write undoes, by its place in `input.changes`. */
  undoOf: (number | null)[]
}

const unchanged = (a: MixParamValue | null, b: MixParamValue | null) =>
  a !== null && b !== null && sameMixValue(a, b)

/**
 * Logs the broadcast mix's writes on the virtual mixer, as applyTracked logs the console's: each with the value it
 * replaced (a drag as one change, from where it began to its last value; back where it began, none), and the
 * skipped ones with why. One transaction for the group.
 */
export function logBroadcastWrites(log: BroadcastLog): {
  applied: MixChange[]
  skipped: MixChange[]
  /** Something was logged, rewritten or removed. */
  touched: boolean
  /** A drag rewrote the change it began: the log pings only when it begins and ends. */
  quiet: boolean
} {
  const { input, groupId, writes, skipped, undoOf } = log
  const user =
    input.userId == null
      ? null
      : { id: input.userId, name: getUserById(input.userId)?.name ?? null }
  const entry = (
    change: BroadcastValue,
  ): Omit<ChangeEntry, 'before' | 'after' | 'status' | 'skipReason'> => ({
    groupId,
    source: input.source,
    reason: input.reason,
    change,
    undoOf: undoOf[input.changes.indexOf(change)] ?? null,
    user,
    agent: input.agent ?? null,
    sessionId: input.sessionId ?? null,
    mixer: { kind: 'virtual', id: VIRTUAL_MIXER_ID },
  })
  const { gesture } = input
  const applied: MixChange[] = []
  let logSkipped: MixChange[] = []
  let touched = false
  let moved = false
  getDatabase().transaction(
    () => {
      for (const { change, before, after } of writes) {
        const key = mixValueKey(change.target, change.param)
        const row = gesture ? gestureRow(gesture.id, key) : undefined
        if (row) moved = true
        const from = row ? row.before : before
        let id: number | null = null
        if (unchanged(from, after)) {
          if (row?.id != null) {
            deleteChange(row.id)
            touched = true
          }
        } else {
          const logged = upsertChange({
            ...entry(change),
            id: row?.id ?? undefined,
            groupId: row?.groupId ?? groupId,
            before: from,
            after,
            status: 'applied',
            skipReason: null,
          })
          applied.push(logged)
          id = logged.id
        }
        if (gesture) {
          const kept = { id, groupId: row?.groupId ?? groupId, before: from }
          keepGestureRow(gesture.id, key, kept, gesture.end)
        }
      }
      logSkipped = skipped
        .filter(({ change, before }) => !unchanged(before, change.value))
        .map(({ change, before, skip }) =>
          upsertChange({
            ...entry(change),
            before,
            after: null,
            status: 'skipped',
            skipReason: skip,
          }),
        )
    },
    { behavior: 'immediate' },
  )
  return {
    applied,
    skipped: logSkipped,
    touched: touched || applied.length + logSkipped.length > 0,
    quiet: moved && !gesture?.end && logSkipped.length === 0,
  }
}
