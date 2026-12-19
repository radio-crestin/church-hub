import type { Database } from 'bun:sqlite'

/**
 * The effect type change whose new effect reset a setting
 * (`mixing_changes.reset_of`), CH-323: shown with it and undone with it.
 * Changes logged before it have none. Idempotent.
 */
export function addMixingChangeResetOf(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_changes)')
    .all()
  if (columns.length === 0) return
  if (columns.some((column) => column.name === 'reset_of')) return
  db.run('ALTER TABLE mixing_changes ADD COLUMN reset_of INTEGER')
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_changes_reset_of ON mixing_changes (reset_of)',
  )
}
