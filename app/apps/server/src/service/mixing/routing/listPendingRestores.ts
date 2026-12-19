import { asc, eq } from 'drizzle-orm'

import { restoreHolderText } from './restoreHolderText'
import { routingHolder } from './routingHolder'
import type { RoutingRestore } from './types'
import { getDatabase } from '../../../db'
import { mixingRoutingRestores } from '../../../db/schema/mixing-recordings'

/** When this run of Church Hub started: a restore point older than this was left by a run that stopped early. */
const RUN_STARTED_AT = Date.now()

/** Every console's routing waiting to be put back, or the one console's, oldest first: one point per owner. */
export function listPendingRestores(consoleId?: string): RoutingRestore[] {
  const rows = getDatabase()
    .select()
    .from(mixingRoutingRestores)
    .where(
      consoleId === undefined
        ? undefined
        : eq(mixingRoutingRestores.consoleId, consoleId),
    )
    .orderBy(asc(mixingRoutingRestores.createdAt))
    .all()
  return rows.map((row) => ({
    consoleId: row.consoleId,
    label: row.label,
    holder: restoreHolderText(
      row.owner as RoutingRestore['owner'],
      row.ownerId,
    ),
    before: row.before as Record<string, string | number>,
    owner: row.owner as RoutingRestore['owner'],
    ownerId: row.ownerId,
    recordingId: row.recordingId,
    createdAt: row.createdAt.toISOString(),
    fromEarlierRun: row.createdAt.getTime() < RUN_STARTED_AT,
    running:
      routingHolder({
        kind: row.owner as RoutingRestore['owner'],
        id: row.ownerId,
      }) !== null,
  }))
}
