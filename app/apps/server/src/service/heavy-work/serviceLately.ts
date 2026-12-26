import { serviceInProgress } from './serviceInProgress'
import { getPresentationState } from '../presentation/presentation-state'

/** Between two songs the screens may stay empty this long. */
const PAUSE_MS = 5 * 60 * 1000

/** Whether a service is on, or its last slide went away just now. */
export function serviceLately(): boolean {
  return (
    serviceInProgress() ||
    Date.now() - getPresentationState().updatedAt < PAUSE_MS
  )
}
