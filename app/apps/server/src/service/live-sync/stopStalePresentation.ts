import { LIVE_STATE_MAX_AGE_MS } from './shouldAdoptLive'
import {
  getPresentationState,
  stopPresentation,
} from '../presentation/presentation-state'

/**
 * A browser server starting again keeps what its screens showed when it
 * stopped, the church's live state as it last heard it (the stream then
 * brings it up to date); only one older than a service is cleared.
 */
export function stopStalePresentation(): void {
  const { updatedAt } = getPresentationState()
  if (Date.now() - updatedAt > LIVE_STATE_MAX_AGE_MS) stopPresentation()
}
