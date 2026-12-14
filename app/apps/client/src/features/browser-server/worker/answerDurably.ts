import { changesWritten, persistMovedDatabase, type Storage } from './database'

/**
 * Answers a request with what it wrote already on storage: while the
 * database is in memory (writeInMemory, a first sync or a guest's library
 * going in), a request that changed it copies it to its OPFS file before
 * its answer goes out. A page that saves a setting and reloads (the
 * language), or a tab closed right after a song is saved, keeps the write.
 */
export async function answerDurably<T>(
  storage: Storage,
  answer: () => Promise<T>,
): Promise<T> {
  const before = changesWritten(storage)
  const answered = await answer()
  if (changesWritten(storage) !== before) persistMovedDatabase(storage)
  return answered
}
