import { readSetupBackup } from './readSetupBackup'
import { requireOpenSetup } from './requireOpenSetup'
import { requirePlanCurrent } from './requirePlanCurrent'
import { changedSettings } from './settings/changedSettings'
import { setupSession } from './setupSession'
import { relinkStage } from './stage/relinkStage'
import { saveSetupPerformers } from './stage/saveSetupPerformers'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { toConsoleChanges } from './toConsoleChanges'
import { applyTracked } from '../changes/applyTracked'
import { inConsoleTurn } from '../changes/consoleTurn'
import { currentConsole } from '../recordings/currentConsole'
import { refuseOverRecordings } from '../routing/refuseOverRecordings'
import { takeScene } from '../scenes/takeSnapshot'
import type { MixValue } from '../types'

export interface AppliedSetup {
  setupId: string
  status: 'applied'
  /** Parameters written (only those that differed). */
  count: number
  changeGroupId: string
  /** The console backup taken just before ("Before console setup", Mixing › Snapshots): the whole console as it was. */
  backupId: number
  /** The snapshot the applied console was saved as, when the apply named one and every write went through. */
  sceneId?: number
  /** Every write was taken and read back as planned. */
  complete: boolean
  /** The write the console refused; the ones after it were not sent. */
  failed: { change: MixValue; error: string } | null
  /** Addresses that don't read back as planned. */
  unverified: string[]
  /** Settings this console doesn't have: never sent. */
  skipped: string[]
  /** Stage mics and sources that followed their input to a new channel. */
  stageMoves: string[]
  /** "2 created, 1 linked" and a line per changed role or monitor; only once the console is as planned. */
  performers?: { summary: string; reported: string[] }
}

/**
 * Applies a setup, as the person who approved it, in the console's turn (a
 * second Apply waits, then finds it applied): takes a console backup, reads
 * the scene nodes it touches and keeps them (what undo restores), refuses
 * when they moved since the plan, writes only what differs in one change
 * group (a person's layout, so no agent rate limit and no locks), reads them
 * back to verify, and only then moves the stage's mics with their channels,
 * saves the performers and, given `sceneName`, saves the console as that
 * snapshot. A partial apply is still undoable.
 */
export function applySetup(
  setupId: string,
  userId: number | null,
  sceneName?: string,
): Promise<AppliedSetup> {
  const __q = performance.now()
  return inConsoleTurn(async () => {
    const __t = performance.now()
    console.log(`[T331] apply:queued ${(__t - __q).toFixed(0)}ms`)
    const setup = requireOpenSetup(setupId)
    const session = setupSession(setup)
    const kind = session.address.kind
    const beforeLines = await readSetupBackup(session, setup.settings)
    requirePlanCurrent(setup, beforeLines, kind)
    const changes = changedSettings(beforeLines, setup.settings, kind)
    refuseOverRecordings(
      currentConsole().key,
      changes.map((s) => s.address),
    )
    const backup = await takeScene({
      kind: 'backup',
      name: 'Before console setup',
    })
    console.log(`[T331] apply:afterBackupScene ${(performance.now() - __t).toFixed(0)}ms`)
    const result = await applyTracked({
      changes: toConsoleChanges(changes),
      source: 'operator',
      reason: 'Console setup',
      userId,
      lock: false,
    })
    // All of them: writes that left a value as it was aren't logged, and a
    // failed write's tail is checked (it reads back unchanged) and harmless to restore.
    const written = changes
    console.log(`[T331] apply:afterApplyTracked ${(performance.now() - __t).toFixed(0)}ms`)
    const after = await readSetupBackup(session, written)
    const unverified = changedSettings(after, written, kind).map(
      (s) => s.address,
    )
    const complete = result.failed === null && unverified.length === 0
    const moves = complete ? relinkStage(setup.roomId, setup.plan) : []
    const performers =
      complete && setup.plan.performers?.length
        ? saveSetupPerformers(setup.roomId, setup.plan.performers)
        : undefined
    const scene =
      complete && sceneName?.trim()
        ? await takeScene({ kind: 'snapshot', name: sceneName })
        : undefined
    console.log(`[T331] apply:beforeUpsert ${(performance.now() - __t).toFixed(0)}ms`)
    upsertConsoleSetup({
      ...setup,
      status: 'applied',
      beforeLines,
      written,
      changeGroupId: result.groupId,
      performersBefore: performers?.saved ?? null,
      stageMoves: moves,
      appliedAt: Date.now(),
    })
    return {
      setupId,
      status: 'applied',
      count: result.applied.length,
      changeGroupId: result.groupId,
      backupId: backup.id,
      ...(scene && { sceneId: scene.id }),
      complete,
      failed: result.failed,
      unverified,
      skipped: setup.skipped,
      stageMoves: moves.map(
        (m) => `${m.micId ?? m.sourceId}: ch ${m.from} → ${m.to}`,
      ),
      ...(performers && {
        performers: {
          summary: performers.summary,
          reported: performers.reported,
        },
      }),
    }
  })
}
