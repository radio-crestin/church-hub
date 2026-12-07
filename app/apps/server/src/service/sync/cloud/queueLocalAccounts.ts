import { getRawDatabase } from '../../../db'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from '../pendingSeqSql'
import { SYNCED_TABLES, syncedRowsSql } from '../syncedTables'

/**
 * This PC's own accounts the church doesn't have yet, and their roles,
 * queued as the server's (no author): a PC that recovered a church (a new
 * or reinstalled PC, or one taking over a church founded on the web) is
 * used by people whose accounts are only here, and the service refuses
 * edits from anyone who is no user of the church: an account's own edit
 * queued before is sent as the server's too. Run once the first sync's pull
 * matched what the church already has (roles by name), so only what it
 * lacks goes up.
 */
export function queueLocalAccounts(): void {
  const db = getRawDatabase()
  db.run(BUMP_PENDING_SEQ)
  for (const synced of SYNCED_TABLES) {
    if (synced.entityType !== 'role' && synced.entityType !== 'user') continue
    db.query(
      `INSERT INTO sync_pending (entity_type, entity_uuid, queued_at, author, seq)
       SELECT ?1, uuid, unixepoch(), NULL, ${PENDING_SEQ}
         FROM (${syncedRowsSql(synced)})
        WHERE uuid NOT IN (SELECT entity_uuid FROM sync_versions WHERE entity_type = ?1)
           ON CONFLICT (entity_type, entity_uuid) DO UPDATE SET
              author = NULL, queued_at = excluded.queued_at, seq = excluded.seq`,
    ).run(synced.entityType)
  }
}
