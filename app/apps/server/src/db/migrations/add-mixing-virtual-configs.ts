import type { Database } from 'bun:sqlite'

/**
 * The virtual mixer's saved configurations (CH-324): what it runs on the
 * console's USB channels for the broadcast, as JSON by section (Host FX
 * chains, the broadcast mix). This computer's, like its console: never
 * synced. Idempotent.
 */
export function addMixingVirtualConfigs(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_virtual_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      settings TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
}
