import { consoleHolders } from './held/consoleHolders'
import { heldAddresses } from './held/heldAddresses'
import { inSetupTurn } from './held/inSetupTurn'
import { withoutHeld } from './held/withoutHeld'
import { removeSetupHostFx } from './hostfx/removeSetupHostFx'
import { readSetupBackup } from './readSetupBackup'
import { retypedFxSlots } from './reloadedFxParams'
import { restoreSetupBackup } from './restoreSetupBackup'
import { changedSettings } from './settings/changedSettings'
import { setupSession } from './setupSession'
import { moveStageBack } from './stage/moveStageBack'
import { undoSetupPerformers } from './stage/undoSetupPerformers'
import { requireConsoleSetup } from './store/requireConsoleSetup'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { undoGroupNow } from '../changes/undo/undoGroupNow'
import { MixingConflictError, MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'
import { currentConsole } from '../recordings/currentConsole'
import { refuseOverRecordings } from '../routing/refuseOverRecordings'
import { takeScene } from '../scenes/takeSnapshot'
import { getActiveConsole } from '../tools/getActiveConsole'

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
  /** The Host FX slots the setup added, removed first (each put back what it changed). */
  hostFxRemoved: string[]
}

/** An applied setup by id; MixingInputError when it is not applied. */
function requireApplied(setupId: string) {
  const setup = requireConsoleSetup(setupId)
  const { written, beforeLines, changeGroupId } = setup
  if (setup.status !== 'applied' || !written || !beforeLines || !changeGroupId)
    throw new MixingInputError(
      `Console setup ${setupId} is not applied: nothing to undo`,
    )
  return { setup, written, beforeLines, changeGroupId }
}

/**
 * Puts the console back as it was before a setup: first the Host FX it
 * added are removed (each in its own routing turn), then in the console's routing
 * turn and then its console turn (a second Undo waits, then finds it
 * undone): a console backup first, then its change group undone when none
 * of its parameters moved since, it loaded no X Air effect and no Host FX
 * slot or monitor holds one now, else the values it kept written back,
 * except what those hold (in one change group of its own, undoable from
 * Mixing › Changes); only once the console took all of it do the stage's
 * mics go back to their channels and the performers part is taken back.
 * When the console refuses a write, the setup stays applied (undo it again)
 * and MixingConflictError says what was left.
 */
export async function undoSetup(
  setupId: string,
  caller: ToolCaller,
): Promise<UndoneSetup> {
  const hostFxRemoved = await removeSetupHostFx(
    requireApplied(setupId).setup,
    caller,
  )
  const by = {
    userId: caller.userId,
    agent: caller.kind === 'agent' ? caller.agent : null,
  }
  return inSetupTurn(async () => {
    const { setup, written, beforeLines, changeGroupId } =
      requireApplied(setupId)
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
    const current = await readSetupBackup(session, written)
    // What a Host FX slot or a monitor holds now stays theirs: then only the backup's other values go back.
    const free = withoutHeld(
      written,
      heldAddresses(consoleHolders(getActiveConsole().console?.id)),
    ).free
    // An X Air effect it loaded is put back from the backup with all its
    // parameters: its change group has only those the setup wrote.
    const groupUndoes =
      free.length === written.length &&
      changedSettings(current, written, kind).length === 0 &&
      retypedFxSlots(written, kind).length === 0
    const grouped = groupUndoes
      ? await undoGroupNow(changeGroupId, { force: false, ...by })
      : null
    const restored =
      grouped && grouped.refused.length === 0 && grouped.failed === null
        ? null
        : await restoreSetupBackup(beforeLines, free, current, kind, by)
    const failed = restored ? restored.failed : (grouped?.failed ?? null)
    if (failed)
      throw new MixingConflictError(
        `Console setup ${setupId} is only partly undone: the console refused a write (${failed.error}). It stays applied: undo it again once the console answers. The console as it was before this undo is backup ${backup.id}.`,
      )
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
      backupId: backup.id,
      performers,
      hostFxRemoved,
    }
  })
}
