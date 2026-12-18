import type { Database } from 'bun:sqlite'

/**
 * Adds Mixing's snapshots and console backups (`mixing_scenes`) and the
 * the Changes view's locators (`mixing_locators`); see db/schema/mixing.ts. Idempotent.
 */
export function addMixingScenes(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_scenes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      origin TEXT NOT NULL,
      console_id TEXT,
      family TEXT NOT NULL,
      name TEXT NOT NULL,
      scn TEXT NOT NULL,
      node_count INTEGER NOT NULL,
      missing TEXT,
      hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  // Databases made before scenes kept what the console never answered for.
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_scenes)')
    .all()
  if (!columns.some((column) => column.name === 'missing')) {
    db.run('ALTER TABLE mixing_scenes ADD COLUMN missing TEXT')
  }
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_scenes_kind ON mixing_scenes (kind, console_id)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_locators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_locators_at ON mixing_locators (at)',
  )
}
