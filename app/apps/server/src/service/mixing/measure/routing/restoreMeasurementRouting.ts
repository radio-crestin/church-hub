import { deletePendingRestore } from './pending/deletePendingRestore'
import { readPendingRestore } from './pending/readPendingRestore'
import type { UndoOptions } from '../../changes/undo/types'
import { undoGroup } from '../../changes/undo/undoGroup'
import { MixingInputError } from '../../console/mixingErrors'
import { requireConsole } from '../requireConsole'

/**
 * Puts a measurement's routing back by undoing its change set through the
 * change log: every value gets what it had before the routing. A value
 * someone moved since is refused unless forced. Once nothing failed, the
 * console has no routing pending.
 */
export async function restoreMeasurementRouting(
  groupId: string,
  options: UndoOptions,
) {
  const { consoleId } = requireConsole()
  const pending = readPendingRestore(consoleId)
  if (pending && pending.groupId !== groupId) {
    throw new MixingInputError(
      `The routing pending on this console is ${pending.groupId} (speaker ${pending.speakerId}), not ${groupId}`,
    )
  }
  const result = (await undoGroup(groupId, options)) ?? {
    undone: [],
    refused: [],
    failed: null,
  }
  if (pending && result.failed === null) deletePendingRestore(consoleId)
  return { restored: result.undone.length, ...result }
}
