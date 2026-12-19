import { getAppliedGroup } from '../../changes/log/getAppliedGroup'
import type { UndoOptions } from '../../changes/undo/types'
import { undoChanges } from '../../changes/undo/undoChanges'
import type { ToolCaller } from '../../mcp/types'
import { addObservationAs, roomMemorySource } from '../../memory'
import { requireRoom } from '../../rooms/requireRoom'
import { requireConsole } from '../requireConsole'
import { deleteMeasurementCorrections } from '../store/deleteMeasurementCorrections'
import { readMeasurementCorrections } from '../store/readMeasurementCorrections'

/**
 * Puts back what measure_apply_corrections changed for a measurement: its
 * change sets' changes not undone yet, undone as one through the change
 * log, so each value gets what it had before the first apply. A value
 * someone moved since is refused unless forced; corrections.json keeps the
 * rest to undo until all is back.
 */
export async function undoCorrections(
  roomId: string | undefined,
  measurementId: string,
  options: UndoOptions,
  caller: ToolCaller,
) {
  const room = requireRoom(roomId)
  const corrections = readMeasurementCorrections(room.id, measurementId)
  if (!corrections) {
    return {
      restored: 0,
      note: 'No corrections from this measurement are on the console.',
    }
  }
  for (const plan of corrections.plans) {
    requireConsole(plan.consoleId)
  }
  const open = corrections.changeSets
    .flatMap((groupId) => getAppliedGroup(groupId))
    .filter((change) => change.undoneBy === null)
  const result =
    open.length > 0
      ? await undoChanges(open, options)
      : { undone: [], refused: [], failed: null }
  const done = result.refused.length === 0 && result.failed === null
  if (done) deleteMeasurementCorrections(room.id, measurementId)
  if (result.undone.length > 0) {
    addObservationAs(caller, roomMemorySource(room.id), {
      topic: 'speakers',
      text: `Undid the corrections from measurement ${measurementId}${done ? '' : ' (some values were moved since and kept)'}.`,
    })
  }
  return {
    restored: result.undone.length,
    ...result,
    ...(!done && {
      next: 'Some values were not put back: `refused` changed_since means someone moved them since (force: true puts them back anyway, only when the user agrees); `failed` is one the console refused.',
    }),
  }
}
