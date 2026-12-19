import type { Database } from 'bun:sqlite'

/** The Church Hub session (terminal tab) an agent made a mixing change in (`mixing_changes.session_id`). Idempotent. */
export function addMixingChangeSession(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_changes)')
    .all()
  if (columns.some((column) => column.name === 'session_id')) return
  db.run('ALTER TABLE mixing_changes ADD COLUMN session_id TEXT')
}
