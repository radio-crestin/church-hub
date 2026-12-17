import { mixingRequest } from './mixingRequest'
import type { TrackedResult } from '../types'

/** Puts everything changed since `at` back as it was then, as one change; null when nothing changed. */
export function restoreMoment(at: number): Promise<TrackedResult | null> {
  return mixingRequest<TrackedResult | null>('changes/moment', { at })
}
