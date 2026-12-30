import type { Database } from 'bun:sqlite'

/**
 * Adds `auto_connect_chosen` to obs_config. Up to v0.1.122 Church Hub
 * connected to OBS at every start, whatever its switch said (CH-451): where
 * it was used before, the switch is on now, so OBS stays connected after the
 * update. Idempotent: only while the column is missing.
 */
export function connectObsAtStart(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(obs_config)')
    .all()
  if (columns.some((column) => column.name === 'auto_connect_chosen')) return
  db.run(
    'ALTER TABLE obs_config ADD COLUMN auto_connect_chosen INTEGER NOT NULL DEFAULT 0',
  )
  db.run('UPDATE obs_config SET auto_connect = 1, auto_connect_chosen = 1')
}
