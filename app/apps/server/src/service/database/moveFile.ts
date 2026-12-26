import { copyFile, rename } from 'node:fs/promises'

/**
 * Puts a file in another's place, at once. Windows refuses it for a file a
 * handle still holds open: its content is copied there instead, and the
 * caller removes or overwrites the one left behind.
 */
export async function moveFile(from: string, to: string): Promise<void> {
  try {
    await rename(from, to)
  } catch {
    await copyFile(from, to)
  }
}
