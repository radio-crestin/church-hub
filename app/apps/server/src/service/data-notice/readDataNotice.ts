import { existsSync, readFileSync } from 'node:fs'

import { dataFolderFile } from './dataFolderFile'
import type { DataNotice } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('data-notice')

export const DATA_NOTICE_FILE = 'data-notice.json'

/**
 * The notice about this computer's data that waits to be dismissed, or null.
 * An unreadable file (cut short by a power loss) is logged and read as none:
 * it must not stop the start.
 */
export function readDataNotice(): DataNotice | null {
  const file = dataFolderFile(DATA_NOTICE_FILE)
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf-8')) as DataNotice
  } catch (error) {
    logger.warning(`Unreadable ${file}, no notice shown: ${error}`)
    return null
  }
}
