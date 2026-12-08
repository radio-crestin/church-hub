import seededBeforeTracking from './defaults-seeded-before-tracking.json'
import type { Database } from 'bun:sqlite'

const tableExists = (db: Database, name: string) =>
  db
    .query<{ n: number }, [string]>(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?",
    )
    .get(name)?.n === 1

/**
 * Creates seeded_defaults, where seedOnce remembers each default it seeded
 * (never synced). Versions before it seeded every default on every start,
 * so on a database they seeded (it has roles) every default they shipped
 * (defaults-seeded-before-tracking.json, frozen) was offered already: those
 * are recorded without seeding them again. One missing now, the church
 * removed. Defaults added after that list reach every database once.
 */
export function trackSeededDefaults(db: Database): void {
  if (tableExists(db, 'seeded_defaults')) return
  const seededBefore =
    (db.query<{ n: number }, []>('SELECT COUNT(*) AS n FROM roles').get()?.n ??
      0) > 0
  db.transaction(() => {
    db.run(`CREATE TABLE seeded_defaults (
      item TEXT PRIMARY KEY NOT NULL,
      seeded_at INTEGER NOT NULL DEFAULT (unixepoch())
    )`)
    if (!seededBefore) return
    const record = db.query('INSERT INTO seeded_defaults (item) VALUES (?)')
    for (const item of seededBeforeTracking) record.run(item)
  })()
}
