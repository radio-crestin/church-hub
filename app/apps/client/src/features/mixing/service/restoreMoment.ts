import { mixingRequest } from './mixingRequest'
import type { RestoreResult } from '../types'

/**
 * Puts the sound changed since `at` back as it was then, as one change (the
 * setup stays); null when nothing changed.
 */
export function restoreMoment(at: number): Promise<RestoreResult | null> {
  return mixingRequest<RestoreResult | null>('changes/moment', { at })
}
