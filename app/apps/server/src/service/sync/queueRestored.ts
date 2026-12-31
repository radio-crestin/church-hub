import { setEditBase } from './join-edits/editBases'
import { isJoinable } from './join-edits/joinableRows'
import { dirtyKey } from './mergeLibraries'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from './pendingSeqSql'
import type { ApplyOp } from './types'
import { getRawDatabase } from '../../db'

/**
 * Queues a row that brings back what an older version's edit left out of
 * the church's (`restoredOn`), as the server's own change on it. One edited
 * here waits in the queue already, on what it was edited from.
 */
export function queueRestored({ entityType, uuid, restoredOn }: ApplyOp): void {
  if (!restoredOn) return
  const db = getRawDatabase()
  const isQueued = db
    .query<{ n: number }, [string, string]>(
      'SELECT 1 AS n FROM sync_pending WHERE entity_type = ? AND entity_uuid = ?',
    )
    .get(entityType, uuid)
  if (isQueued) return
  db.run(BUMP_PENDING_SEQ)
  db.query(
    `INSERT INTO sync_pending (entity_type, entity_uuid, queued_at, seq)
     VALUES (?, ?, unixepoch(), ${PENDING_SEQ})`,
  ).run(entityType, uuid)
  if (isJoinable(dirtyKey(entityType, uuid)))
    setEditBase(entityType, restoredOn)
}
