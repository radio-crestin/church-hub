import { BackupCheckError } from './BackupCheckError'
import { SQLiteError } from 'bun:sqlite'
import { getRawDatabase } from '../../db/connection'
import { createLogger } from '../../utils/logger'

const logger = createLogger('backup')

/**
 * Writes a consistent snapshot of the live database to `destinationPath` (a
 * new temp file) with `VACUUM INTO`: SQLite reads it in one read
 * transaction, so what another connection (the song updates' worker) writes
 * or checkpoints meanwhile can't tear it, as a plain copy of app.db could.
 * The copy is compacted, needs no WAL file (rollback journal mode), and is
 * written page by page, never held in memory. bun:sqlite has no online
 * backup API; serialize() would hold the whole database in memory.
 *
 * A live database SQLite finds damaged fails the backup as a failed check.
 */
export function snapshotDatabase(destinationPath: string): void {
  try {
    getRawDatabase().run('VACUUM INTO ?', [destinationPath])
  } catch (error) {
    if (!isDamaged(error)) throw error
    logger.error(`The database can't be backed up, it is damaged: ${error}`)
    throw new BackupCheckError()
  }
}

const isDamaged = (error: unknown) =>
  error instanceof SQLiteError &&
  (error.code?.startsWith('SQLITE_CORRUPT') ||
    error.code?.startsWith('SQLITE_NOTADB'))
