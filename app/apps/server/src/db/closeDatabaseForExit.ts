import { closeSync, fsyncSync, openSync } from 'node:fs'

import {
  journalFile,
  journalPath,
  LARGE_JOURNAL_BYTES,
} from './checkpoint/journalFile'
import { closeDatabase } from './connection'

/**
 * Closes the database as the server ends. SQLite then copies the whole
 * journal into the database and waits for the disk: after a service or a
 * first start that took over 20 s on a busy one, with the quit, the update or
 * the next start waiting for the port. So a large journal stays as it is, and
 * startCheckpoints copies it once the app runs again. Bun closes the database
 * on every exit of its own, so the process then ends itself for good, after
 * what others do at the exit.
 */
export function closeDatabaseForExit(): void {
  const journal = journalFile()
  if (!journal || journal.size < LARGE_JOURNAL_BYTES) return closeDatabase()
  process.on('exit', () => process.kill(process.pid, 'SIGKILL'))
  flushToDisk(journalPath())
}

/**
 * What the system still holds in memory goes to the disk, as the copy would
 * have made it: the computer may lose its power right after the app closes.
 */
function flushToDisk(path: string): void {
  // Windows flushes only a file open for writing.
  const file = openSync(path, 'r+')
  try {
    fsyncSync(file)
  } finally {
    closeSync(file)
  }
}
