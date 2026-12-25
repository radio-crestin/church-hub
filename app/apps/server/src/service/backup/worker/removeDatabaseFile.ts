import { rm } from 'node:fs/promises'

/**
 * Removes a temp database and what SQLite keeps beside it: a step stopped
 * half way starts again on a clean file, or the old journal would be played
 * back into the new one.
 */
export async function removeDatabaseFile(path: string): Promise<void> {
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    await rm(`${path}${suffix}`, { force: true })
  }
}
