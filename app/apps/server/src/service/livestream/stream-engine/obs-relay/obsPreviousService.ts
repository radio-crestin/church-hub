import {
  deleteServerSecret,
  readServerSecret,
  upsertServerSecret,
} from '../../../server-secrets'
import type { OBSStreamService } from '../../types'

/**
 * OBS's stream destination before Church Hub set its own, to give back when
 * the source goes back to "OBS → YouTube". Sealed: it may hold OBS's
 * YouTube stream key.
 */
const PREVIOUS = 'livestream_obs_previous_service'

export function readObsPreviousService(): OBSStreamService | null {
  const stored = readServerSecret(PREVIOUS)
  return stored ? (JSON.parse(stored) as OBSStreamService) : null
}

export function saveObsPreviousService(service: OBSStreamService): void {
  upsertServerSecret(PREVIOUS, JSON.stringify(service))
}

export function forgetObsPreviousService(): void {
  deleteServerSecret(PREVIOUS)
}
