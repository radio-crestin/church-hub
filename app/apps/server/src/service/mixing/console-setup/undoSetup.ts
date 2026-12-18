import { readSetupBackup } from './readSetupBackup'
import { restoreSetupBackup } from './restoreSetupBackup'
import { changedSettings } from './settings/changedSettings'
import { setupSession } from './setupSession'
import { moveStageBack } from './stage/moveStageBack'
import { undoSetupPerformers } from './stage/undoSetupPerformers'
import { requireConsoleSetup } from './store/requireConsoleSetup'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { undoGroup } from '../changes/undo/undoGroup'
import { MixingInputError } from '../console/mixingErrors'
import type { MixValue } from '../types'

export interface UndoneSetup {
  setupId: string
  status: 'undone'
  /**
   * undo-group: nothing changed since, so the setup's change group was undone
   * as one; backup: something did, so the values read before applying were
   * written back where the console differs from them.
   */
  how: 'undo-group' | 'backup'
  count: number
  failed: { change: MixValue; error: string } | null
  /** What happened to the performers the setup saved. */
  performers: string[]
}

/**
 * Puts the console back as it was before a setup: its change group undone
 * when none of its parameters moved since, else the backup it kept written
 * back (in one change group of its own, undoable from Mixing › Changes);
 * then the stage's mics go back to their channels and the performers part is
 * taken back.
 */
/** Who undoes: the person, and the agent when one asked over MCP (named in the change log). */
export interface SetupUndoer {
  userId: number | null
  agent: string | null
}

export async function undoSetup(
  setupId: string,
  by: SetupUndoer,
): Promise<UndoneSetup> {
  const setup = requireConsoleSetup(setupId)
  const { written, beforeLines, changeGroupId } = setup
  if (setup.status !== 'applied' || !written || !beforeLines || !changeGroupId)
    throw new MixingInputError(
      `Console setup ${setupId} is not applied: nothing to undo`,
    )
  const session = setupSession(setup)
  const kind = session.address.kind
  const current = await readSetupBackup(session, written)
  const untouched = changedSettings(current, written, kind).length === 0
  const grouped = untouched
    ? await undoGroup(changeGroupId, { force: false, ...by })
    : null
  const restored =
    grouped && grouped.refused.length === 0
      ? null
      : await restoreSetupBackup(beforeLines, written, current, kind, by)
  moveStageBack(setup.roomId, setup.stageMoves ?? [])
  const performers = setup.performersBefore
    ? undoSetupPerformers(setup.roomId, setup.performersBefore)
    : []
  upsertConsoleSetup({ ...setup, status: 'undone', undoneAt: Date.now() })
  return {
    setupId,
    status: 'undone',
    how: restored ? 'backup' : 'undo-group',
    count: restored ? restored.applied.length : (grouped?.undone.length ?? 0),
    failed: restored ? restored.failed : (grouped?.failed ?? null),
    performers,
  }
}
