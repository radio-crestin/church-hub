import type { HeavyJob } from '../../service/heavy-work/types'
import { getRawDatabase } from '../connection'

/**
 * Copies what was saved from the database's journal (its -wal file) into the
 * database file. PASSIVE: saves and reads go on meanwhile.
 */
export const checkpointJob: HeavyJob<null, void> = () => {
  getRawDatabase().run('PRAGMA wal_checkpoint(PASSIVE)')
}
