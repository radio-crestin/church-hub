import type { Database } from 'bun:sqlite'

/**
 * Runs `replace` in the caller's transaction without the triggers that
 * clear a song's lyrics hash at each of its slides: 150,000 of them would
 * triple the time it takes, and the songs bring their hash along.
 */
export function withoutSlideTriggers(db: Database, replace: () => void): void {
  const triggers = db
    .query<{ name: string; sql: string }, []>(
      `SELECT name, sql FROM main.sqlite_master
       WHERE type = 'trigger' AND name LIKE 'songs_content_hash_slide_%'`,
    )
    .all()
  for (const { name } of triggers) db.run(`DROP TRIGGER main.${name}`)
  replace()
  for (const { sql } of triggers) db.run(sql)
}
