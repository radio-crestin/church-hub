import { getDatabase } from '../../../../db'
import { mixingRingouts } from '../../../../db/schema/mixing'
import type { RingOutRecord } from '../run/types'

const toDate = (ms: number | null) => (ms === null ? null : new Date(ms))

/** Keeps a ring-out as given: when it starts, again when it ends and when it is undone. */
export function upsertRingOut(record: RingOutRecord): void {
  const row = {
    consoleId: record.consoleId,
    consoleName: record.consoleName,
    roomId: record.roomId,
    micChannel: record.micChannel,
    intoTarget: JSON.stringify(record.into),
    raise: record.raise,
    groupId: record.groupId,
    backupId: record.backupId,
    by: JSON.stringify(record.by),
    result: record.result === null ? null : JSON.stringify(record.result),
    startedAt: new Date(record.startedAt),
    finishedAt: toDate(record.finishedAt),
    undoneAt: toDate(record.undoneAt),
  }
  getDatabase()
    .insert(mixingRingouts)
    .values({ ...row, id: record.id })
    .onConflictDoUpdate({ target: mixingRingouts.id, set: row })
    .run()
}
