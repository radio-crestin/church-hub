import { getDatabase } from '../../../../db'
import { mixingConsoleSetups } from '../../../../db/schema/mixing-console-setups'
import { emitMixingEvent } from '../../mixingEvents'
import type { ConsoleSetup } from '../types'

const json = (value: unknown) => (value === null ? null : JSON.stringify(value))
const date = (ms: number | null) => (ms === null ? null : new Date(ms))

/** Saves a console setup as it is now, and tells the app (`setup`). */
export function upsertConsoleSetup(setup: ConsoleSetup): ConsoleSetup {
  const values = {
    roomId: setup.roomId,
    status: setup.status,
    consoleKind: setup.consoleKind,
    request: JSON.stringify(setup.request),
    plan: JSON.stringify(setup.plan),
    settings: JSON.stringify(setup.settings),
    diff: JSON.stringify(setup.diff),
    skipped: JSON.stringify(setup.skipped),
    beforeLines: json(setup.beforeLines),
    written: json(setup.written),
    changeGroupId: setup.changeGroupId,
    performersBefore: json(setup.performersBefore),
    stageMoves: json(setup.stageMoves),
    createdBy: setup.createdBy,
    requestedBy: setup.requestedBy,
    createdAt: new Date(setup.createdAt),
    appliedAt: date(setup.appliedAt),
    undoneAt: date(setup.undoneAt),
  }
  getDatabase()
    .insert(mixingConsoleSetups)
    .values({ id: setup.id, ...values })
    .onConflictDoUpdate({ target: mixingConsoleSetups.id, set: values })
    .run()
  emitMixingEvent({ type: 'setup' })
  return setup
}
