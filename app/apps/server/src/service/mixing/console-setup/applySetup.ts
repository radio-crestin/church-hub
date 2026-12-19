import { consoleHolders } from './held/consoleHolders'
import { heldAddresses } from './held/heldAddresses'
import { inSetupTurn } from './held/inSetupTurn'
import { withoutHeld } from './held/withoutHeld'
import { addSetupHostFx, type SetupHostFx } from './hostfx/addSetupHostFx'
import { readSetupBackup } from './readSetupBackup'
import { requireOpenSetup } from './requireOpenSetup'
import { requirePlanCurrent } from './requirePlanCurrent'
import { changedSettings } from './settings/changedSettings'
import { setupSession } from './setupSession'
import { relinkStage } from './stage/relinkStage'
import { saveSetupPerformers } from './stage/saveSetupPerformers'
import { requireConsoleSetup } from './store/requireConsoleSetup'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { toConsoleChanges } from './toConsoleChanges'
import { applyTracked } from '../changes/applyTracked'
import { requireSetupPermission } from '../console/requireSetupPermission'
import type { ToolCaller } from '../mcp/types'
import { currentConsole } from '../recordings/currentConsole'
import { refuseOverRecordings } from '../routing/refuseOverRecordings'
import { takeScene } from '../scenes/takeSnapshot'
import { getActiveConsole } from '../tools/getActiveConsole'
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
  /** The effects the setup added on the computer (Host FX), only once the console is as planned; undo removes them. */
  hostFx?: SetupHostFx[]
}

/**
 * Applies a setup, as the person who approved it, in the console's routing
 * turn and then its console turn (a second Apply waits, then finds it
 * applied; no Host FX slot or monitor is put on meanwhile, and none of what
 * they hold is written): takes a console backup, reads
 * the scene nodes it touches and keeps them (what undo restores), refuses
 * when they moved since the plan, writes only what differs in one change
 * group (a person's layout, so no agent rate limit and no locks), reads them
 * back to verify, and only then moves the stage's mics with their channels,
 * saves the performers and, given `sceneName`, saves the console as that
 * snapshot. Then, outside those turns, the Host FX it planned are added on
 * the computer (each takes its own routing turn). A partial apply is still undoable. What it writes of the
 * console's setup (routing, +48V, its own settings) needs `mixing.setup`
 * from the person applying it (requireSetupPermission): refused before
 * the backup, nothing written.
 */
export async function applySetup(
  setupId: string,
  by: ToolCaller,
  sceneName?: string,
): Promise<AppliedSetup> {
  const applied = await applyConsole(setupId, by, sceneName)
  if (!applied.complete) return applied
  const setup = requireConsoleSetup(setupId)
  if (!setup.plan.hostFx?.length) return applied
  return { ...applied, hostFx: await addSetupHostFx(setup, by) }
}

function applyConsole(
  setupId: string,
  by: ToolCaller,
  sceneName?: string,
): Promise<AppliedSetup> {
  return inSetupTurn(async () => {
    const setup = requireOpenSetup(setupId)
    const session = setupSession(setup)
    const kind = session.address.kind
    const beforeLines = await readSetupBackup(session, setup.settings)
    requirePlanCurrent(setup, beforeLines, kind)
    // What a Host FX slot or a monitor came to hold since the plan stays theirs.
    const changes = withoutHeld(
      changedSettings(beforeLines, setup.settings, kind),
      heldAddresses(consoleHolders(getActiveConsole().console?.id)),
    ).free
    const consoleChanges = toConsoleChanges(changes)
    requireSetupPermission(consoleChanges, by.permissions)
    refuseOverRecordings(
      currentConsole().key,
      changes.map((s) => s.address),
    )
    const backup = await takeScene({
      kind: 'backup',
      name: 'Before console setup',
    })
    const result = await applyTracked({
      changes: consoleChanges,
      source: 'operator',
      reason: 'Console setup',
      userId: by.userId,
      lock: false,
    })
    // All of them: writes that left a value as it was aren't logged, and a
    // failed write's tail is checked (it reads back unchanged) and harmless to restore.
    const written = changes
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
