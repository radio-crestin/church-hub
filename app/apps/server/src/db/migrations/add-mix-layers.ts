import type { Database } from 'bun:sqlite'

/**
 * Mixing's three layers (service/mixing/follow): the default mix and its
 * overrides per OBS scene and per song. Each holds only the values it sets,
 * as JSON MixValue[]. This computer's, like its console: never synced.
 * Idempotent.
 */
export function addMixLayers(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mix_layers (
      scope TEXT NOT NULL,
      key TEXT NOT NULL,
      mix_values TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (scope, key)
    )
  `)
}
