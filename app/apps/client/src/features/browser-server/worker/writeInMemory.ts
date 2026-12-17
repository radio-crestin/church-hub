import { moveToMemory, type Storage, saveMovedDatabase } from './database'
import { yieldToRequests } from '../../../../../server/src/utils/requestPriority'

/**
 * Runs `write` (a church's whole library read for the first time, or a
 * guest's song library past its first songs) on the database moved into
 * memory, then saves it to its OPFS file in one write.
 * On OPFS each commit writes again every page it touched, and the journal
 * before it: a first sync committing slice by slice wrote 290 MB for a
 * 26,000-song library, half its time, and more on a slower phone (smaller
 * slices, more commits). Requests answered meanwhile read and write the
 * same database, in memory: a stop (another tab taking the server over)
 * saves it first (releaseStorage); a tab closed midway loses what was
 * written since the move (an edit made meanwhile with it), and its next
 * start reads the church again.
 */
export async function writeInMemory<T>(
  storage: Storage,
  file: string,
  write: () => Promise<T>,
): Promise<T> {
  if (!storage.pool) return write()
  moveToMemory(storage, file)
  try {
    return await write()
  } finally {
    // Its save takes a second on a phone: what waits goes first.
    await yieldToRequests()
    saveMovedDatabase(storage)
  }
}
