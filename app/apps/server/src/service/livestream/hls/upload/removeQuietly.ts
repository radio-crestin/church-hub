import { rm } from 'node:fs/promises'

import { createLogger } from '../../../../utils/logger'

const logger = createLogger('hls-upload')

/**
 * Deletes a file or folder already in the bucket. A lock (Windows, an
 * antivirus) is only a warning: the upload goes on and never sends it again.
 */
export async function removeQuietly(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true })
  } catch (error) {
    logger.warning(`Couldn't delete ${path}, already uploaded: ${error}`)
  }
}
