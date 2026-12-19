import { activeRingOut } from './activeRingOut'
import { raiseTarget } from './raiseTarget'
import { intoLabel, micLabel } from './ringOutLabels'
import { inConsoleTurn } from '../../changes/consoleTurn'
import { getAppliedGroup } from '../../changes/log/getAppliedGroup'
import { mixValueKey } from '../../changes/mixValueKey'
import type { UndoOptions } from '../../changes/undo/types'
import { undoChanges } from '../../changes/undo/undoChanges'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { addObservationAs, roomMemorySource } from '../../memory'
import { emitMixingEvent } from '../../mixingEvents'
import { text } from '../../planText/planText'
import { currentConsole } from '../../recordings/currentConsole'
import { readRingOut } from '../store/readRingOuts'
import { upsertRingOut } from '../store/upsertRingOut'

/**
 * Puts back what a ring-out changed, as one undo: the gain it raised first, so the notches stay in until the gain is
 * back down, then the EQ bands as they were. A value moved since is refused unless forced; the run stays undoable
 * until all of it is back.
 */
export async function undoRingOut(
  id: string,
  options: UndoOptions,
  caller: ToolCaller,
) {
  const record = readRingOut(id)
  if (!record) throw new MixingInputError(`No ring-out "${id}" (ringout_list)`)
  if (activeRingOut()?.record.id === id) {
    throw new MixingConflictError(
      'That ring-out is still running: stop it first (ringout_stop)',
      text('ringout.stillRunning'),
    )
  }
  const { device } = currentConsole()
  if (record.consoleId !== device.consoleId) {
    throw new MixingConflictError(
      `That ring-out was on ${record.consoleName}, not the console connected now: connect it to undo`,
      text('ringout.otherConsole', { console: record.consoleName }),
    )
  }
  const open = getAppliedGroup(record.groupId).filter(
    (change) => change.undoneBy === null,
  )
  const gain = mixValueKey(
    raiseTarget(record.micChannel, record.into, record.raise),
    'level',
  )
  const isGain = (c: (typeof open)[number]) =>
    mixValueKey(c.change.target, c.change.param) === gain
  // undoChanges writes newest first: the gain, listed last, goes back first.
  const ordered = [...open.filter((c) => !isGain(c)), ...open.filter(isGain)]
  const result =
    ordered.length > 0
      ? await inConsoleTurn(() => undoChanges(ordered, options))
      : { undone: [], refused: [], failed: null }
  const done = result.refused.length === 0 && result.failed === null
  if (done) {
    record.undoneAt = Date.now()
    upsertRingOut(record)
  }
  if (result.undone.length > 0) {
    addObservationAs(caller, roomMemorySource(record.roomId), {
      topic: 'feedback',
      text: `Undid the ring-out of ${micLabel(record.micChannel)} into ${intoLabel(record.into)}${done ? '' : ' (some values were moved since and kept)'}.`,
    })
  }
  emitMixingEvent({ type: 'ringout' })
  return {
    restored: result.undone.length,
    ...result,
    ...(!done && {
      next: 'Some values were not put back: `refused` changed_since means someone moved them since (force: true puts them back anyway, only when the user agrees); `failed` is one the console refused.',
    }),
  }
}
