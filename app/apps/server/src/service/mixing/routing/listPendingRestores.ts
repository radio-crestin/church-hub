import { eq } from 'drizzle-orm'

import type { RoutingRestore } from './types'
import { getDatabase } from '../../../db'
import { mixingRoutingRestores } from '../../../db/schema/mixing-recordings'

/** When this run of Church Hub started: a restore point older than this was left by a run that stopped early. */
const RUN_STARTED_AT = Date.now()

/** Every console's routing waiting to be put back, or the one console's. */
export function listPendingRestores(consoleId?: string): RoutingRestore[] {
  const rows = getDatabase()
    .select()
    .from(mixingRoutingRestores)
    .where(
      consoleId === undefined
        ? undefined
        : eq(mixingRoutingRestores.consoleId, consoleId),
    )
    .all()
  return rows.map((row) => ({
    consoleId: row.consoleId,
    label: row.label,
    before: row.before as Record<string, string | number>,
    owner: row.owner as RoutingRestore['owner'],
    recordingId: row.recordingId,
    createdAt: row.createdAt.toISOString(),
    fromEarlierRun: row.createdAt.getTime() < RUN_STARTED_AT,
  }))
}
