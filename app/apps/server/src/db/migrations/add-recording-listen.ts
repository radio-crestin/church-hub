import type { Database } from 'bun:sqlite'

/**
 * Adds `listen` to mixing_recordings: what a listen recorded it through (the listen tool's take, CH-307); null for
 * every other recording. Idempotent: only adds the column when it is missing.
 */
export function addRecordingListen(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_recordings)')
    .all()
  if (columns.some((column) => column.name === 'listen')) return
  db.run('ALTER TABLE mixing_recordings ADD COLUMN listen TEXT')
}
