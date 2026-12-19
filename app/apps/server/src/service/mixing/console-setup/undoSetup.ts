import { readSetupBackup } from './readSetupBackup'
import { retypedFxSlots } from './reloadedFxParams'
import { restoreSetupBackup } from './restoreSetupBackup'
import { changedSettings } from './settings/changedSettings'
import { setupSession } from './setupSession'
import { moveStageBack } from './stage/moveStageBack'
import { undoSetupPerformers } from './stage/undoSetupPerformers'
import { requireConsoleSetup } from './store/requireConsoleSetup'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { inConsoleTurn } from '../changes/consoleTurn'
import { undoGroupNow } from '../changes/undo/undoGroupNow'
import { MixingConflictError, MixingInputError } from '../console/mixingErrors'
import { currentConsole } from '../recordings/currentConsole'
import { refuseOverRecordings } from '../routing/refuseOverRecordings'
import { takeScene } from '../scenes/takeSnapshot'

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
  /** The console backup taken just before ("Before undoing console setup", Mixing › Snapshots). */
  backupId: number
  /** What happened to the performers the setup saved. */
  performers: string[]
}

/** Who undoes: the person, and the agent when one asked over MCP (named in the change log). */
export interface SetupUndoer {
  userId: number | null
  agent: string | null
}

/**
 * Puts the console back as it was before a setup, in the console's turn (a
 * second Undo waits, then finds it undone): a console backup first, then its
 * change group undone when none of its parameters moved since (and it
 * loaded no X Air effect), else the values it kept written back (in one change group of its own, undoable from
 * Mixing › Changes); only once the console took all of it do the stage's
 * mics go back to their channels and the performers part is taken back.
 * When the console refuses a write, the setup stays applied (undo it again)
 * and MixingConflictError says what was left.
 */
export function undoSetup(
  setupId: string,
  by: SetupUndoer,
): Promise<UndoneSetup> {
  const __q = performance.now()
  return inConsoleTurn(async () => {
    const __t = performance.now()
    console.log(`[T331] undo:queued ${(__t - __q).toFixed(0)}ms`)
    const setup = requireConsoleSetup(setupId)
    const { written, beforeLines, changeGroupId } = setup
    if (
      setup.status !== 'applied' ||
      !written ||
      !beforeLines ||
      !changeGroupId
    )
      throw new MixingInputError(
        `Console setup ${setupId} is not applied: nothing to undo`,
      )
    const session = setupSession(setup)
    const kind = session.address.kind
    refuseOverRecordings(
      currentConsole().key,
      written.map((s) => s.address),
    )
    const backup = await takeScene({
      kind: 'backup',
      name: 'Before undoing console setup',
    })
    console.log(`[T331] undo:afterBackupScene ${(performance.now() - __t).toFixed(0)}ms`)
    const current = await readSetupBackup(session, written)
    // An X Air effect it loaded is put back from the backup with all its
    // parameters: its change group has only those the setup wrote.
    console.log(`[T331] undo:afterRead ${(performance.now() - __t).toFixed(0)}ms`)
    const groupUndoes =
      changedSettings(current, written, kind).length === 0 &&
      retypedFxSlots(written, kind).length === 0
    const grouped = groupUndoes
      ? await undoGroupNow(changeGroupId, { force: false, ...by })
      : null
    console.log(`[T331] undo:afterGroup ${(performance.now() - __t).toFixed(0)}ms`)
    const restored =
      grouped && grouped.refused.length === 0 && grouped.failed === null
        ? null
        : await restoreSetupBackup(beforeLines, written, current, kind, by)
    console.log(`[T331] undo:afterRestore ${(performance.now() - __t).toFixed(0)}ms`)
    const failed = restored ? restored.failed : (grouped?.failed ?? null)
    if (failed)
      throw new MixingConflictError(
        `Console setup ${setupId} is only partly undone: the console refused a write (${failed.error}). It stays applied: undo it again once the console answers. The console as it was before this undo is backup ${backup.id}.`,
      )
    moveStageBack(setup.roomId, setup.stageMoves ?? [])
    const performers = setup.performersBefore
      ? undoSetupPerformers(setup.roomId, setup.performersBefore)
      : []
    console.log(`[T331] undo:beforeUpsert ${(performance.now() - __t).toFixed(0)}ms`)
    upsertConsoleSetup({ ...setup, status: 'undone', undoneAt: Date.now() })
    return {
      setupId,
      status: 'undone',
      how: restored ? 'backup' : 'undo-group',
      count: restored ? restored.applied.length : (grouped?.undone.length ?? 0),
      backupId: backup.id,
      performers,
    }
  })
}
