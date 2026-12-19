import { BackupCheckError } from './BackupCheckError'
import { Database } from 'bun:sqlite'
import { createLogger } from '../../utils/logger'

const logger = createLogger('backup')

/**
 * Checks the finished copy at `path` with SQLite's `quick_check` (every page
 * and record readable and in order; a tenth of `integrity_check`'s time on
 * a large database) before it is kept or uploaded. Throws BackupCheckError,
 * logging what SQLite found, when it fails.
 */
export function checkBackupCopy(path: string): void {
  let problems: string[]
  try {
    const db = new Database(path, { readonly: true })
    try {
      problems = db
        .query<{ quick_check: string }, []>('PRAGMA quick_check')
        .all()
        .map((row) => row.quick_check)
    } finally {
      db.close(true)
    }
  } catch (error) {
    problems = [String(error)]
  }
  if (problems.length === 1 && problems[0] === 'ok') return
  logger.error(
    `Backup copy failed its check, not kept: ${problems.slice(0, 5).join('; ')}`,
  )
  throw new BackupCheckError()
}
