import { randomUUID } from 'node:crypto'

import { gestureRow, keepGestureRow } from './gestures'
import { countAutomationWrites } from './guard/automationWrites'
import { type GuardedChange, guardChanges } from './guard/guardChanges'
import { soloLoopSkips } from './guard/soloLoopSkips'
import { deleteChange } from './log/deleteChange'
import { type ChangeEntry, upsertChange } from './log/upsertChange'
import { mixValueKey } from './mixValueKey'
import type { MixChange, TrackedApply, TrackedResult } from './types'
import { sameMixValue } from './undo/sameMixValue'
import { endOperatorMove } from './watchOperator'
import { getDatabase } from '../../../db'
import { saveInBackground } from '../../../db/writeTurns'
import { getUserById } from '../../users/users'
import { applyMix } from '../console/applyMix'
import { namedSettingNow } from '../console/namedSetting'
import { normalizeMixValues } from '../console/normalizeMixValues'
import { phonesWriteAsksFirst } from '../listen/phonesWriteAsksFirst'
import { mixingLogger } from '../logger'
import { consoleMixer } from '../mixers/consoleMixer'
import { emitMixingEvent } from '../mixingEvents'
import type { MixParamValue } from '../types'

const isGuarded = (source: TrackedApply['source']) =>
  source === 'automation' || source === 'ai'

const unguarded = (input: TrackedApply): GuardedChange[] =>
  input.changes.map((change) => ({ change, current: false, skip: null }))

/** A change that leaves the value as it was: written, never logged. */
const unchanged = (before: MixParamValue | null, after: MixParamValue | null) =>
  before !== null && after !== null && sameMixValue(before, after)

/**
 * The one way Church Hub changes the console's sound. Automation's and the
 * assistant's changes are checked first (the safety
 * limits): those refused are skipped. Whoever writes, a change that would
 * break the console's solo loop is skipped too, unless `confirmSoloLoop`
 * (soloLoopSkips), and an agent's change of what the headphones play is refused whole while
 * someone needs them (phonesWriteAsksFirst). The rest are written through applyMix,
 * and each change, applied or skipped, is logged in one group (before →
 * after, who, why, when); then `mixing_changed` pings with `what: 'changes'`.
 * A change that leaves its value as it was is written but never logged, so a
 * group keeps only its real changes, and one with none logs nothing.
 * Throws as applyMix
 * does (not connected, a change the console doesn't have): nothing written,
 * nothing logged. `undoOf` (an undo's own) names the change each one undoes; `gone` the
 * changes undone by a setting going with its model, by the setting's key.
 * A drag's writes (`gesture`) reach the console at once and are logged as one
 * change, from the value before the drag to its last one; a drag back to
 * where it began removes its change. Each change is
 * named by its one name first, so a raw console name (`mix/on`, a
 * `console` address) meets the same checks as its strip's own.
 */
export async function applyTracked(
  request: TrackedApply,
  undoOf: (number | null)[] = [],
  gone: ReadonlyMap<string, number> = new Map(),
): Promise<TrackedResult> {
  const input = {
    ...request,
    changes: normalizeMixValues(request.changes),
  }
  const mixer = consoleMixer(input.mixer)
  await phonesWriteAsksFirst(input)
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
    sessionId: input.sessionId ?? null,
    mixer,
  })
  const { gesture } = input
  let gestureMoved = false
  let removed = false
  const loggedApplied: MixChange[] = []
  let loggedSkipped: MixChange[] = []
  // One transaction for the group's rows: a console setup logs hundreds, and a
  // commit each blocked the server for seconds on a busy disk.
  const log = () => {
    // The change logged for the value last asked for: the effect type change whose new effect reset the settings after it.
    let askedId: number | null = null
    // The model it took the place of, which the settings reset after it were of.
    let oldModel = ''
    for (const { change, asked, before, after } of applied) {
      const key = mixValueKey(change.target, change.param)
      const row = gesture ? gestureRow(gesture.id, key) : undefined
      if (row) gestureMoved = true
      const from = row ? row.before : before
      let id: number | null = null
      if (unchanged(from, after)) {
        if (row?.id != null) {
          deleteChange(row.id)
          removed = true
        }
      } else {
        const logged = upsertChange({
          ...entry(change, asked === null ? change : allowed[asked]?.change),
          id: row?.id ?? undefined,
          groupId: row?.groupId ?? groupId,
          before: from,
          after,
          status: 'applied',
          skipReason: null,
          setting: namedSettingNow(
            change,
            asked === null ? oldModel : undefined,
          ),
          resetOf: asked === null ? askedId : null,
          ...(asked === null &&
            gone.has(key) && { undoOf: gone.get(key) as number }),
        })
        loggedApplied.push(logged)
        id = logged.id
      }
      if (asked !== null) {
        askedId = id
        oldModel = String(before)
      }
      if (gesture) {
        const kept = { id, groupId: row?.groupId ?? groupId, before: from }
        keepGestureRow(gesture.id, key, kept, gesture.end)
      }
    }
    loggedSkipped = checked
      .filter((c) => c.skip !== null && !unchanged(c.current, c.change.value))
      .map(({ change, current, skip }) =>
        upsertChange({
          ...entry(change),
          before: current,
          after: null,
          status: 'skipped',
          setting: namedSettingNow(change),
          skipReason: skip,
        }),
      )
  }
  await saveInBackground(() =>
    getDatabase().transaction(log, { behavior: 'immediate' }),
  )
  if (loggedSkipped.length > 0) {
    mixingLogger.info('Skipped mix changes', {
      source: input.source,
      skipped: loggedSkipped.map((c) => [c.change, c.skipReason]),
    })
  }

  // What the console reset as it took a value (a new effect's defaults) was nobody's move: never counted.
  const written = applied.filter(({ asked }) => asked !== null)
  const keys = written.map(({ change }) =>
    mixValueKey(change.target, change.param),
  )
  for (const key of keys) endOperatorMove(key)
  if (guarded && !input.unpaced)
    countAutomationWrites(keys, input.source === 'ai')
  // A drag's moves rewrite its one change: the log pings when it begins and ends.
  const quietMove = gestureMoved && !gesture?.end && loggedSkipped.length === 0
  if (
    (loggedApplied.length + loggedSkipped.length > 0 ||
      removed ||
      (gestureMoved && gesture?.end)) &&
    !quietMove
  ) {
    emitMixingEvent({ type: 'changes' })
  }
  return {
    groupId,
    mixer,
    applied: loggedApplied,
    skipped: loggedSkipped,
    failed,
    ...(loop.notes && { soloLoop: loop.notes }),
  }
}
