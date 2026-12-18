import type { mixingConsoleSetups } from '../../../../db/schema/mixing-console-setups'
import type { ConsoleSetup, SetupStatus } from '../types'

type Row = typeof mixingConsoleSetups.$inferSelect

const parsed = <T>(text: string | null): T | null =>
  text === null ? null : JSON.parse(text)

export function toConsoleSetup(row: Row): ConsoleSetup {
  return {
    id: row.id,
    roomId: row.roomId,
    status: row.status as SetupStatus,
    consoleKind: row.consoleKind,
    request: JSON.parse(row.request),
    plan: JSON.parse(row.plan),
    settings: JSON.parse(row.settings),
    diff: JSON.parse(row.diff),
    skipped: JSON.parse(row.skipped),
    beforeLines: parsed(row.beforeLines),
    written: parsed(row.written),
    changeGroupId: row.changeGroupId,
    performersBefore: parsed(row.performersBefore),
    stageMoves: parsed(row.stageMoves),
    createdBy: row.createdBy,
    requestedBy: row.requestedBy,
    createdAt: row.createdAt.getTime(),
    appliedAt: row.appliedAt?.getTime() ?? null,
    undoneAt: row.undoneAt?.getTime() ?? null,
  }
}
