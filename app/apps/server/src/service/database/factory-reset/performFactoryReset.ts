import type { FactoryResetOptions } from './factoryResetJob'
import { createLogger } from '../../../utils/logger'
import { HeavyJobStoppedError } from '../../heavy-work/errors'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { rebuildSearchIndexes } from '../../search-index/rebuildSearchIndexes'

const logger = createLogger('factory-reset')

export interface FactoryResetResult {
  success: boolean
  message: string
  error?: string
}

/**
 * Performs a factory reset by clearing configuration tables and re-seeding
 * defaults (factoryResetJob), apart from the server.
 *
 * Always resets:
 * - Screens and the church's own slide templates
 * - App settings
 *
 * Optionally resets (via options):
 * - Bible translations (includeBibles: true)
 * - Songs and song categories (includeSongs: true)
 *
 * Always preserves:
 * - Users and permissions
 */
export async function performFactoryReset(
  options: FactoryResetOptions = {},
): Promise<FactoryResetResult> {
  const { includeBibles = false, includeSongs = false } = options
  try {
    await runHeavyJob('factory-reset', options)
    if (includeSongs || includeBibles) {
      await rebuildSearchIndexes({
        songs: includeSongs,
        songsChanged: includeSongs,
        bible: includeBibles,
      })
    }
    const reset = ['screens', 'settings']
    if (includeBibles) reset.push('Bible translations')
    if (includeSongs) reset.push('songs')
    return {
      success: true,
      message: `Factory reset completed. Restored defaults for: ${reset.join(', ')}.`,
    }
  } catch (error) {
    if (error instanceof HeavyJobStoppedError) throw error
    const message = error instanceof Error ? error.message : 'Unknown error'
    logger.error(`Factory reset failed: ${message}`)
    return { success: false, message: 'Factory reset failed', error: message }
  }
}
