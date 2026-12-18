import { mixingRequest } from './mixingRequest'
import type { RestoreResult } from '../types'

/**
 * Puts the sound changed since `at` back as it was then, as one change
 * (the setup too with `withSetup`); null when nothing changed.
 */
export function restoreMoment(
  at: number,
  withSetup = false,
): Promise<RestoreResult | null> {
  return mixingRequest<RestoreResult | null>('changes/moment', {
    at,
    withSetup,
  })
}
