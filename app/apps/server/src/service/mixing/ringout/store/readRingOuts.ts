import { desc, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingRingouts } from '../../../../db/schema/mixing'
import type { RingOutRaise, RingOutRecord } from '../run/types'

type Row = typeof mixingRingouts.$inferSelect

const recordOf = (row: Row): RingOutRecord => ({
  id: row.id,
  consoleId: row.consoleId,
  consoleName: row.consoleName,
  roomId: row.roomId,
  micChannel: row.micChannel,
  into: JSON.parse(row.intoTarget),
  raise: row.raise as RingOutRaise,
  groupId: row.groupId,
  backupId: row.backupId,
  by: JSON.parse(row.by),
  result: row.result === null ? null : JSON.parse(row.result),
  startedAt: row.startedAt.getTime(),
  finishedAt: row.finishedAt?.getTime() ?? null,
  undoneAt: row.undoneAt?.getTime() ?? null,
})

/** One ring-out, or null. */
export function readRingOut(id: string): RingOutRecord | null {
  const row = getDatabase()
    .select()
    .from(mixingRingouts)
    .where(eq(mixingRingouts.id, id))
    .get()
  return row ? recordOf(row) : null
}

/** A room's ring-outs, newest first. */
export function listRingOuts(roomId: string, limit: number): RingOutRecord[] {
  return getDatabase()
    .select()
    .from(mixingRingouts)
    .where(eq(mixingRingouts.roomId, roomId))
    .orderBy(desc(mixingRingouts.startedAt))
    .limit(limit)
    .all()
    .map(recordOf)
}
