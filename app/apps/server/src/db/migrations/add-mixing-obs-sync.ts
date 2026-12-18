import type { Database } from 'bun:sqlite'

/**
 * Adds Mixing's OBS camera sync profiles (`mixing_obs_sync_profiles`); see
 * db/schema/mixing-obs-sync.ts. Idempotent.
 */
export function addMixingObsSync(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_obs_sync_profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      scene_name TEXT,
      settings TEXT NOT NULL,
      run_id TEXT,
      saved_at INTEGER NOT NULL
    )
  `)
}
