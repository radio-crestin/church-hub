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
  let done = ''
  let running = false
  const run = async () => {
    const journal = statSync(`${getDatabasePath()}-wal`, {
      throwIfNoEntry: false,
    })
    if (running || !journal || journal.size < LARGE_JOURNAL_BYTES) return
    // Nothing saved since the last time. Its size too: Windows may keep the
    // time of a file that stays open.
    const saved = `${journal.mtimeMs} ${journal.size}`
    if (saved === done) return
    running = true
    try {
      await runHeavyJob('database-checkpoint', null)
      done = saved
    } catch (error) {
      logger.warning(`The database's journal stays large: ${error}`)
    } finally {
      running = false
    }
  }
  setInterval(() => void run(), EVERY_MS)
}
