import type { Database } from 'bun:sqlite'

/**
 * Mixing's three layers as they were kept before Automations (CH-429):
 * the default mix and its overrides per OBS scene and per song. Each holds only the values it sets,
 * as JSON MixValue[]. This computer's, like its console: never synced.
 * Not made again once they moved (move-mix-layers-into-automations).
 */
export function addMixLayers(db: Database): void {
  const moved = db
    .query(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'mixer_automations'",
    )
    .get()
  if (moved) return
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
