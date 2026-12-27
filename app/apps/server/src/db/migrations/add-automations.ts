import type { Database } from 'bun:sqlite'

/**
 * The automations people make for a mixer (`mixer_automations`: when a scene
 * or a song comes on, or always, set these values) and the history of what
 * every automation did (`automation_runs`). This computer's, like its
 * mixers: never synced. Idempotent.
 */
export function addAutomations(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixer_automations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_kind TEXT NOT NULL CHECK (trigger_kind IN ('always', 'scene', 'song')),
      trigger_keys TEXT NOT NULL,
      mixer_kind TEXT,
      mixer_id TEXT,
      mix_values TEXT NOT NULL,
      at_end TEXT NOT NULL CHECK (at_end IN ('restore', 'leave')),
      is_enabled INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS automation_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      automations TEXT NOT NULL,
      cause TEXT NOT NULL,
      result TEXT NOT NULL,
      change_group TEXT,
      at INTEGER NOT NULL
    )
  `)
}
