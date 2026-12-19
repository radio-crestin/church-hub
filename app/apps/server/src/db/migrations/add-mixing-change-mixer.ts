import type { Database } from 'bun:sqlite'

/**
 * Which mixer each mixing change went to (`mixing_changes.mixer_kind`,
 * `mixer_id`), CH-324: the console (a saved console's id) or the virtual
 * mixer. The changes logged before it were all made on the console chosen
 * then, so they take the console connected at start. Idempotent.
 */
export function addMixingChangeMixer(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_changes)')
    .all()
  if (columns.length === 0) return
  if (columns.some((column) => column.name === 'mixer_kind')) return
  db.run(
    "ALTER TABLE mixing_changes ADD COLUMN mixer_kind TEXT NOT NULL DEFAULT 'console'",
  )
  db.run('ALTER TABLE mixing_changes ADD COLUMN mixer_id TEXT')
  db.run(`
    UPDATE mixing_changes SET mixer_id = (
      SELECT json_extract(value, '$.id') FROM app_settings WHERE key = 'mixing_console'
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_changes_mixer ON mixing_changes (mixer_id)',
  )
}
