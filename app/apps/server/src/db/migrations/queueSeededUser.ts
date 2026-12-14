import type { Database } from 'bun:sqlite'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from '../../service/sync/pendingSeqSql'

/**
 * A seeded account (one of the default accounts) goes to the church as the
 * server's (no author), when this install already syncs; a new one sends it
 * when it joins a church, with its library.
 */
export function queueSeededUser(db: Database, uuid: string): void {
  if (!isSyncing(db)) return
  db.run(BUMP_PENDING_SEQ)
  db.run(
    `INSERT INTO sync_pending (entity_type, entity_uuid, queued_at, author, seq)
     VALUES ('user', ?, unixepoch(), NULL, ${PENDING_SEQ})
     ON CONFLICT (entity_type, entity_uuid) DO NOTHING`,
    [uuid],
  )
}

function isSyncing(db: Database): boolean {
  return !!db
    .query<{ n: number }, []>(
      'SELECT COUNT(*) AS n FROM sync_config WHERE sync_enabled = 1',
    )
    .get()?.n
}
