import { statSync } from 'node:fs'

import { runHeavyJob } from '../../service/heavy-work/runHeavyJob'
import { createLogger } from '../../utils/logger'
import { getDatabasePath } from '../../utils/paths'

const logger = createLogger('db')

const EVERY_MS = 30_000
/** Hundreds of slides' worth of saves: every hour or so in a service. */
const LARGE_JOURNAL_BYTES = 4 * 1024 * 1024

/**
 * Keeps the database's journal small, from a helper: SQLite would do it
 * inside a save of the server's, and on a slow disk hold the slides for as
 * long as writing a thousand pages takes.
 */
export function startCheckpoints(): void {
  let doneAt = 0
  let running = false
  const run = async () => {
    const journal = statSync(`${getDatabasePath()}-wal`, {
      throwIfNoEntry: false,
    })
    if (running || !journal || journal.size < LARGE_JOURNAL_BYTES) return
    // Nothing saved since the last time.
    if (journal.mtimeMs === doneAt) return
    running = true
    try {
      await runHeavyJob('database-checkpoint', null)
      doneAt = journal.mtimeMs
    } catch (error) {
      logger.warning(`The database's journal stays large: ${error}`)
    } finally {
      running = false
    }
  }
  setInterval(() => void run(), EVERY_MS)
}
