import type { HeavyJob } from '../../service/heavy-work/types'
import { getRawDatabase } from '../connection'

/**
 * Copies what was saved from the database's journal (its -wal file) into the
 * database file. In a turn of its own, so that no save of the server's is the
 * one that begins the journal again (beginJournal).
 */
export const checkpointJob: HeavyJob<null, void> = (_, work) =>
  work.write(() => {
    getRawDatabase().run('PRAGMA wal_checkpoint(PASSIVE)')
  })
