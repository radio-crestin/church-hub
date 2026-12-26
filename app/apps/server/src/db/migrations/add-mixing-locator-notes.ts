import type { Database } from 'bun:sqlite'

const COLUMNS = {
  note: "TEXT NOT NULL DEFAULT ''",
  recording_id: 'TEXT',
  recording_at_ms: 'INTEGER',
}

/**
 * Adds a marker's note, and the recording it was put in with its moment there
 * (CH-380), to mixing_locators. Idempotent: only adds the missing columns.
 */
export function addMixingLocatorNotes(db: Database): void {
  const there = new Set(
    db
      .query<{ name: string }, []>('PRAGMA table_info(mixing_locators)')
      .all()
      .map((column) => column.name),
  )
  for (const [name, type] of Object.entries(COLUMNS)) {
    if (!there.has(name)) {
      db.run(`ALTER TABLE mixing_locators ADD COLUMN ${name} ${type}`)
    }
  }
}
