import type { Database } from 'bun:sqlite'

/**
 * Forgets that the defaults of a kind (`setting`, `song_category`, `songs`)
 * were seeded, so the next seed offers them again: a factory reset that
 * clears them asks for them back.
 */
export function forgetSeededDefaults(db: Database, kind: string): void {
  db.run("DELETE FROM seeded_defaults WHERE item LIKE ? || ':%'", [kind])
}
