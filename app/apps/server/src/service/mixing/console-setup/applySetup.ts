import { readSetupBackup } from './readSetupBackup'
import { requireOpenSetup } from './requireOpenSetup'
import { changedSettings } from './settings/changedSettings'
import { setupSession } from './setupSession'
import { relinkStage } from './stage/relinkStage'
import { saveSetupPerformers } from './stage/saveSetupPerformers'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import { toConsoleChanges } from './toConsoleChanges'
import { applyTracked } from '../changes/applyTracked'
import type { MixValue } from '../types'

export interface AppliedSetup {
  setupId: string
  status: 'applied'
  /** Parameters written (only those that differed). */
  count: number
  changeGroupId: string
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
 * Applies a setup, as the person who approved it: reads the scene nodes it
 * touches first and keeps them (the backup undo restores), writes only what
 * differs in one change group (an operator's, so no agent rate limit), reads
 * them back to verify, and only then moves the stage's mics with their
 * channels and saves the performers. A partial apply is still undoable.
 */
export async function applySetup(
  setupId: string,
  userId: number | null,
): Promise<AppliedSetup> {
  const setup = requireOpenSetup(setupId)
  const session = setupSession(setup)
  const kind = session.address.kind
  const beforeLines = await readSetupBackup(session, setup.settings)
  const changes = changedSettings(beforeLines, setup.settings, kind)
  const result = await applyTracked({
    changes: toConsoleChanges(changes),
    source: 'operator',
    reason: 'Console setup',
    userId,
  })
  const written = changes.slice(0, result.applied.length)
  const after = await readSetupBackup(session, written)
  const unverified = changedSettings(after, written, kind).map((s) => s.address)
  const complete = result.failed === null && unverified.length === 0
  const moves = complete ? relinkStage(setup.roomId, setup.plan) : []
  const performers =
    complete && setup.plan.performers?.length
      ? saveSetupPerformers(setup.roomId, setup.plan.performers)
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
    count: written.length,
    changeGroupId: result.groupId,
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
}
