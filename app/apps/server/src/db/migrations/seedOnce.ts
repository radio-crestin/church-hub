import type { Database } from 'bun:sqlite'

/**
 * Seeds a default (a role or one of its permissions, a song category, a
 * church setting, the first admin, the default songs) once per database,
 * remembered under `item` in seeded_defaults (never synced; see
 * track-seeded-defaults.ts). One the church removed afterwards stays
 * removed: seeding it on every start brought it back and sent it to the
 * church's other devices as this one's edit. A default new in an update has
 * no record yet, so it reaches the database once.
 */
export function seedOnce(db: Database, item: string, seed: () => void): void {
  const offered = db
    .query<{ n: number }, [string]>(
      'SELECT COUNT(*) AS n FROM seeded_defaults WHERE item = ?',
    )
    .get(item)?.n
  if (offered) return
  seed()
  db.run('INSERT INTO seeded_defaults (item) VALUES (?)', [item])
}
