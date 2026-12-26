import { beginJournal } from './beginJournal'
import type { HeavyJob } from '../../service/heavy-work/types'
import { getRawDatabase } from '../connection'

/** What a slow disk may take for a whole library. */
const COPY_LIMIT_MS = 10 * 60_000

/** Copies what no one is still reading in the journal: saves go on meanwhile. */
const copyJournal = () => {
  getRawDatabase().run('PRAGMA wal_checkpoint(PASSIVE)')
}

/**
 * Copies what was saved from the database's journal (its -wal file) into the
 * database file. First all of it, however long that takes; then what was
 * saved meanwhile, in a turn of its own, and begins the journal again before
 * a save of the server's would.
 */
export const checkpointJob: HeavyJob<null, void> = (_, work) => {
  work.expect(COPY_LIMIT_MS)
  copyJournal()
  return work.write(() => {
    copyJournal()
    beginJournal()
  })
}
