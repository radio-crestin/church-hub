import { getRawDatabase } from '../connection'

/**
 * Writes one page as it was, once the journal (-wal) was copied into the
 * database: SQLite begins it again at the next save, which waits until the
 * disk has it, a fifth of a second on a busy one. So that is this process,
 * never the server between two slides.
 */
export function beginJournal(): void {
  const db = getRawDatabase()
  const { user_version: version } = db.query('PRAGMA user_version').get() as {
    user_version: number
  }
  db.run(`PRAGMA user_version = ${version}`)
}
