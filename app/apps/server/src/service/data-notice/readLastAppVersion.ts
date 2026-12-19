import { existsSync, readFileSync } from 'node:fs'

import { dataFolderFile } from './dataFolderFile'
import { createLogger } from '../../utils/logger'

const logger = createLogger('data-notice')

export const APP_VERSION_FILE = 'app-version.json'

/**
 * The version of Church Hub that last opened this data, or null before any
 * did (a new install, or data from before it was remembered). An unreadable
 * file is logged and read as none: it must not stop the start.
 */
export function readLastAppVersion(): string | null {
  const file = dataFolderFile(APP_VERSION_FILE)
  if (!existsSync(file)) return null
  try {
    const { version } = JSON.parse(readFileSync(file, 'utf-8')) as {
      version?: unknown
    }
    return typeof version === 'string' ? version : null
  } catch (error) {
    logger.warning(`Unreadable ${file}, its version is unknown: ${error}`)
    return null
  }
}
