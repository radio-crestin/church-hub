import { execFile } from 'node:child_process'

import { createLogger } from '../../../utils/logger'

const logger = createLogger('secret-store')

/**
 * Keeps a macOS key file out of Time Machine, so a copy of the data folder
 * never holds both the database and the key that opens its secrets: a
 * restore on another Mac then resets them, as any restore from another
 * computer does. A sticky exclusion: no admin rights, and it follows the
 * file. Runs in the background (tmutil takes about a second).
 */
export function excludeFromTimeMachine(path: string): void {
  if (process.platform !== 'darwin') return
  execFile(
    '/usr/bin/tmutil',
    ['addexclusion', path],
    { timeout: 10_000 },
    (error) => {
      if (error) {
        logger.warning(`Could not keep ${path} out of Time Machine: ${error}`)
      }
    },
  )
}
