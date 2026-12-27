import type { Database } from 'bun:sqlite'

/**
 * Adds `mixer_id` to mixing_virtual_configs: which virtual mixer a configuration is of, now that there can be more than
 * one (CH-421). Those saved before are the ready-made mixer's. Idempotent: only adds the column when it is missing.
 */
export function addVirtualConfigMixer(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_virtual_configs)')
    .all()
  if (columns.some((column) => column.name === 'mixer_id')) return
  db.run(
    "ALTER TABLE mixing_virtual_configs ADD COLUMN mixer_id TEXT NOT NULL DEFAULT 'virtual'",
  )
}
