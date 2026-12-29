import { randomUUID } from 'node:crypto'

import { effectTypesFirst } from './effectTypesFirst'
import { goneWithModel } from './goneWithModel'
import { removalsToConfirm } from './removalsToConfirm'
import { sameMixValue } from './sameMixValue'
import type { UndoOptions, UndoRefusal, UndoResult } from './types'
import { isBroadcastValue } from '../../broadcast/changes/isBroadcastValue'
import { undoBroadcastChanges } from '../../broadcast/changes/undoBroadcastChanges'
import { connectedSession } from '../../console/consoleConnection'
import { readMixValues } from '../../console/readMixValues'
import { isHostFxValue } from '../../hostfx/changes/isHostFxValue'
import { undoHostFxChanges } from '../../hostfx/changes/undoHostFxChanges'
import { activeMixer } from '../../mixers/activeMixer'
import { isMixerValue } from '../../mixers/changes/isMixerValue'
import { undoMixerChanges } from '../../mixers/changes/undoMixerChanges'
import type { MixParamValue, MixValue } from '../../types'
import { applyTracked } from '../applyTracked'
import { mixValueKey } from '../mixValueKey'
import type { MixChange } from '../types'

function refusalOf(
  change: MixChange,
  force: boolean,
  mixerId: string | null,
): UndoRefusal | null {
  // Written back only on the mixer it was made on: another console isn't connected.
  if (change.mixer && change.mixer.id !== mixerId) {
    return { changeId: change.id, reason: 'other_mixer' }
  }
  if (change.status !== 'applied' || change.before === null) {
    return { changeId: change.id, reason: 'not_undoable' }
  }
  if (change.undoneBy !== null && !force) {
    return { changeId: change.id, reason: 'already_undone' }
  }
  return null
}

const restoring = (change: MixChange) =>
  ({ ...change.change, value: change.before }) as MixValue

/**
 * Writes back what the mixer had before these changes (oldest first): the
 * console's as one undo group, the virtual mixer's Host FX as another
 * (undoHostFxChanges), and the virtual mixers' sound with the mixers added,
 * set up or removed as another (undoBroadcastChanges, undoMixerChanges);
 * refused, per change, when the parameter moved since
 * it was made, unless forced. A person's undo that would remove a mixer
 * writes nothing until they said yes (`confirmRemoval`).
 */
export async function undoChanges(
  changes: MixChange[],
  options: UndoOptions,
): Promise<UndoResult> {
  const asksFirst = removalsToConfirm(changes, options)
  if (asksFirst.length > 0) {
    return { undone: [], refused: asksFirst, failed: null }
  }
  const hostFx = changes.filter((c) => isHostFxValue(c.change))
  const broadcast = changes.filter((c) => isBroadcastValue(c.change))
  const mixers = changes.filter((c) => isMixerValue(c.change))
  if (hostFx.length + broadcast.length + mixers.length === 0) {
    return undoConsoleChanges(changes, options)
  }
  const onConsole = changes.filter(
    (c) =>
      !isHostFxValue(c.change) &&
      !isBroadcastValue(c.change) &&
      !isMixerValue(c.change),
  )
  // A removed mixer comes back before its sound is switched on again, in one group: one undo takes both back.
  const groupId = randomUUID()
  const results = [
    mixers.length ? await undoMixerChanges(mixers, options, groupId) : null,
    onConsole.length ? await undoConsoleChanges(onConsole, options) : null,
    hostFx.length ? await undoHostFxChanges(hostFx, options) : null,
    broadcast.length
      ? await undoBroadcastChanges(broadcast, options, groupId)
      : null,
  ].filter((result): result is UndoResult => result !== null)
  return {
    undone: results.flatMap((result) => result.undone),
    refused: results.flatMap((result) => result.refused),
    failed: results.find((result) => result.failed)?.failed ?? null,
  }
}

async function undoConsoleChanges(
  changes: MixChange[],
  options: UndoOptions,
): Promise<UndoResult> {
  const refused: UndoRefusal[] = []
  const mixerId = activeMixer()?.id ?? null
  const undoable = changes.filter((change) => {
    const refusal = refusalOf(change, options.force, mixerId)
    if (refusal) refused.push(refusal)
    return !refusal
  })
  const current = await readMixValues(undoable.map(restoring))
  // A parameter changed twice in a group is where the last change left it.
  const keyOf = (change: MixChange) =>
    mixValueKey(change.change.target, change.change.param)
  const lastAfter = new Map(undoable.map((c) => [keyOf(c), c.after]))
  const checked = undoable.filter((change, i) => {
    // A setting a new effect reset goes back with its effect, whatever was done to the new one since.
    if (change.resetOf !== null) return true
    const now = current[i] as MixParamValue
    const expected = lastAfter.get(keyOf(change)) as MixParamValue
    if (options.force || sameMixValue(now, expected)) {
      return true
    }
    refused.push({ changeId: change.id, reason: 'changed_since', current: now })
    return false
  })
  // Only when its effect goes back: the old effect's settings mean nothing in another one.
  const typesBack = new Set(checked.map((change) => change.id))
  const goingBack = checked.filter(
    (change) => change.resetOf === null || typesBack.has(change.resetOf),
  )
  // What was set on a model that goes now goes with it: logged as undone by that, not written.
  const gone = goneWithModel(goingBack, connectedSession().address.kind)
  const writable = goingBack.filter((change) => !gone.includes(change))
  if (writable.length === 0) return { undone: [], refused, failed: null }
  // Newest first, so a parameter changed twice ends where it was before both;
  // an effect's type before the parameters set on it.
  const newestFirst = effectTypesFirst([...writable].reverse())
  const result = await applyTracked(
    {
      changes: newestFirst.map(restoring),
      source: 'undo',
      reason: null,
      userId: options.userId,
      agent: options.agent ?? null,
      confirmSoloLoop: options.confirmSoloLoop,
    },
    newestFirst.map((change) => change.id),
    new Map(gone.map((change) => [keyOf(change), change.id])),
  )
  return { undone: result.applied, refused, failed: result.failed }
}
