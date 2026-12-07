import { getRawDatabase } from '../../../db'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from '../pendingSeqSql'
import { SYNCED_TABLES, syncedRowsSql } from '../syncedTables'

/**
 * Every synced row, queued for a new church's first upload: a PC that
 * connects (connectCloudSync), or a browser that founded the church
 * (the web app's joinChurchDatabase). It goes up as the server's own: what
 * was left of a church before (deletions, edits named after its users) has
 * nothing to do with the new one, whose service would refuse it.
 */
export function queueWholeLibrary(): void {
  const db = getRawDatabase()
  db.run('DELETE FROM sync_pending')
  db.run('DELETE FROM sync_tombstones')
  db.run(BUMP_PENDING_SEQ)
  for (const synced of SYNCED_TABLES) {
    db.query(
      `INSERT OR IGNORE INTO sync_pending (entity_type, entity_uuid, queued_at, seq)
       SELECT ?, uuid, unixepoch(), ${PENDING_SEQ}
         FROM (${syncedRowsSql(synced)})`,
    ).run(synced.entityType)
  }
}
