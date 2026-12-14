import { unlink } from 'node:fs/promises'

import { deleteMediaName } from './deleteMediaName'
import { resolveBackgroundMediaPath } from './resolveBackgroundMediaPath'
import { createLogger } from '../../utils/logger'
import { takeDownDeletedMedia } from '../presentation/takeDownDeletedMedia'

const logger = createLogger('background-media')

/**
 * Deletes this computer's copy of a gallery file, and takes it off the
 * displays if they show it (deleted here or elsewhere): false when it held
 * none (also when a concurrent delete removed it first). Throws
 * BackgroundMediaError 400 for a malformed id.
 */
export async function deleteLocalBackgroundMedia(id: string): Promise<boolean> {
  const path = resolveBackgroundMediaPath(id)
  // Off the displays even when it was only in the church's storage.
  takeDownDeletedMedia(id)
  try {
    await unlink(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
  deleteMediaName(id)
  logger.info(`Deleted background media ${id}`)
  return true
}
