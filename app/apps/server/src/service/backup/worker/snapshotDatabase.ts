import type { TaskOf, TaskProgress } from './types'
import { Database } from 'bun:sqlite'
import { createLogger } from '../../../utils/logger'
import { BackupCheckError } from '../BackupCheckError'

const logger = createLogger('backup')

/**
 * Writes a consistent snapshot of the live database to `path` (a new temp
 * file) with `VACUUM INTO`, on a connection of its own: SQLite reads it in
 * one read transaction, so what the server or the song updates' worker
 * writes or checkpoints meanwhile neither waits for it nor can tear it, as
 * a plain copy of app.db could. The copy is compacted, needs no WAL file
 * (rollback journal mode), and is written page by page, never held in
 * memory. bun:sqlite has no online backup API; serialize() would hold the
 * whole database in memory.
 *
 * A live database SQLite finds damaged fails the backup as a failed check.
 */
export function snapshotDatabase(
  { databasePath, path }: TaskOf<'snapshot'>,
  { growing }: TaskProgress,
): void {
  try {
    const db = new Database(databasePath, { readwrite: true })
    try {
      db.run('PRAGMA busy_timeout = 30000')
      growing('copying', path, contentBytes(db))
      db.run('VACUUM INTO ?', [path])
    } finally {
      db.close(true)
    }
  } catch (error) {
    if (!isDamaged(error)) throw error
    logger.error(`The database can't be backed up, it is damaged: ${error}`)
    throw new BackupCheckError()
  }
}

/** What a compacted copy of the database will take on disk. */
export function contentBytes(db: Database): number {
  const read = (name: string) =>
    Object.values(db.query(`PRAGMA ${name}`).get() as object)[0] as number
  return (read('page_count') - read('freelist_count')) * read('page_size')
}

/** bun:sqlite's SQLiteError code (not its class: the browser's shim has none). */
const isDamaged = (error: unknown) =>
  /^SQLITE_(CORRUPT|NOTADB)/.test(String((error as { code?: unknown })?.code))
