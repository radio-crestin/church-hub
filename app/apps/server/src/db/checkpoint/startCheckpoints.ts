import { journalFile, LARGE_JOURNAL_BYTES } from './journalFile'
import { runHeavyJob } from '../../service/heavy-work/runHeavyJob'
import { createLogger } from '../../utils/logger'

const logger = createLogger('db')

const EVERY_MS = 5_000
/** During a service only a journal this large: a church's library, four times. */
const HUGE_JOURNAL_BYTES = 512 * 1024 * 1024

/**
 * Keeps the database's journal small, from a helper, when no service is on:
 * the server reads nothing while the disk writes the copy, and on a slow one
 * the slides would wait for as long. No other connection copies it.
 */
export function startCheckpoints(isServiceOn: () => boolean): void {
  let done = ''
  let running = false
  const run = async () => {
    const journal = journalFile()
    const large = isServiceOn() ? HUGE_JOURNAL_BYTES : LARGE_JOURNAL_BYTES
    if (running || !journal || journal.size < large) return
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
