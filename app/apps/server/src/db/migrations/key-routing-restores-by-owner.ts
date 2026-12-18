import type { Database } from 'bun:sqlite'

/**
 * Restore points one per console and owner (`mixing_routing_restores.owner_id`, in the key): a recording's and a
 * playback's are kept apart, so putting one back never touches the other's. Rebuilds a table an earlier build made
 * with one point per console; a recording's point keeps its recording's id. Idempotent.
 */
export function keyRoutingRestoresByOwner(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_routing_restores)')
    .all()
  if (columns.some((column) => column.name === 'owner_id')) return
  db.transaction(() => {
    db.run(`
      CREATE TABLE mixing_routing_restores_by_owner (
        console_id TEXT NOT NULL,
        owner TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        label TEXT NOT NULL,
        before TEXT NOT NULL,
        recording_id TEXT,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (console_id, owner, owner_id)
      )
    `)
    db.run(`
      INSERT INTO mixing_routing_restores_by_owner
        (console_id, owner, owner_id, label, before, recording_id, created_at)
      SELECT console_id, owner,
        CASE WHEN owner = 'recording' THEN COALESCE(recording_id, '') ELSE '' END,
        label, before, recording_id, created_at
      FROM mixing_routing_restores
    `)
    db.run('DROP TABLE mixing_routing_restores')
    db.run(
      'ALTER TABLE mixing_routing_restores_by_owner RENAME TO mixing_routing_restores',
    )
  })()
}
