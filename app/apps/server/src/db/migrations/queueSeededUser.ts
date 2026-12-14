import type { Database } from 'bun:sqlite'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from '../../service/sync/pendingSeqSql'

/**
 * A default account a start seeded or changed goes to the church as the
 * server's (no author), when this install already syncs; one that doesn't
 * sends it when it joins a church, with its library.
 */
export function queueSeededUser(db: Database, uuid: string): void {
  db.run(BUMP_PENDING_SEQ)
  db.run(
    `INSERT INTO sync_pending (entity_type, entity_uuid, queued_at, author, seq)
     VALUES ('user', ?, unixepoch(), NULL, ${PENDING_SEQ})
     ON CONFLICT (entity_type, entity_uuid) DO NOTHING`,
    [uuid],
  )
}
