import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

import type { AfterUpdate } from './types'
import { createLogger } from '../../utils/logger'
import { dataFolderFile } from '../data-notice/dataFolderFile'

const logger = createLogger('after-update')

const AFTER_UPDATE_FILE = 'after-update.json'

/**
 * The last update, or null (a new install, or the file is unreadable: that
 * is logged, and must not stop the start).
 */
export function readAfterUpdate(): AfterUpdate | null {
  const file = dataFolderFile(AFTER_UPDATE_FILE)
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf-8')) as AfterUpdate
  } catch (error) {
    logger.warning(`Unreadable ${file}, nothing shown after it: ${error}`)
    return null
  }
}

/** Keeps the update, or (null) forgets it. */
export function saveAfterUpdate(update: AfterUpdate | null): void {
  const file = dataFolderFile(AFTER_UPDATE_FILE)
  if (!update) return rmSync(file, { force: true })
  writeFileSync(file, `${JSON.stringify(update)}\n`)
}
