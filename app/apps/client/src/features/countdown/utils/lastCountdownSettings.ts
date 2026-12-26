import { createLogger } from '~/utils/logger'
import { churchScopedKey } from '~/utils/storageScope'
import { parseCountdownConfig } from '../../../../../server/src/service/countdown/parseCountdownConfig'
import type { CountdownConfig } from '../types'

const logger = createLogger('app:countdown')
const key = () => churchScopedKey('church-hub:countdown-last')

/** Keeps the settings of a countdown shown on its own, for the next one. */
export function keepLastSettings(config: CountdownConfig): void {
  localStorage.setItem(key(), JSON.stringify(config))
}

/** The settings this device last showed a countdown with; null when none. */
export function readLastSettings(): CountdownConfig | null {
  const kept = localStorage.getItem(key())
  if (!kept) return null
  try {
    return parseCountdownConfig(JSON.parse(kept))
  } catch (error) {
    logger.warn(`The last countdown's settings are unreadable: ${error}`)
    return null
  }
}
