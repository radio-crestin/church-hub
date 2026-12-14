import { unlink } from 'node:fs/promises'

import { deleteMediaName } from './deleteMediaName'
import { resolveBackgroundMediaPath } from './resolveBackgroundMediaPath'
import { createLogger } from '../../utils/logger'

const logger = createLogger('background-media')

/**
 * Deletes this computer's copy of a gallery file: false when it had none
 * (also when a concurrent delete removed it first). Throws
 * BackgroundMediaError 400 for a malformed id.
 */
export async function deleteLocalBackgroundMedia(id: string): Promise<boolean> {
  try {
    await unlink(resolveBackgroundMediaPath(id))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
  deleteMediaName(id)
  logger.info(`Deleted background media ${id}`)
  return true
}
