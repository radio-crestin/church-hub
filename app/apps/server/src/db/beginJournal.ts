import { getRawDatabase } from './connection'

/**
 * Writes one page as it was, in a heavy job's process, after what it wrote.
 * Once SQLite has copied its journal (-wal) into the database, at the end of a
 * large write, the next one to save begins the journal again, and waits until
 * the disk has it: a fifth of a second on a busy one. So that is this process,
 * never the server between two slides.
 */
export function beginJournal(): void {
  const db = getRawDatabase()
  const { user_version: version } = db.query('PRAGMA user_version').get() as {
    user_version: number
  }
  db.run(`PRAGMA user_version = ${version}`)
}
