import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:question-ui')

/** Where the hashes of agent-made components that are loading right now are kept, across reloads. */
const KEY = 'church-hub-ui-loading'

/**
 * The agent-made components that started loading and never finished: the
 * app froze or closed while they drew, so they wait for a tap next time.
 */
export function framesLeftLoading(): string[] {
  try {
    const hashes: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(hashes)
      ? hashes.filter((h) => typeof h === 'string')
      : []
  } catch (error) {
    logger.warn(`Unreadable ${KEY}, starting it again: ${error}`)
    return []
  }
}
