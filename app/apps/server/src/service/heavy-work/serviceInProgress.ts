import { toLiveContent } from '../live-events/toLiveContent'
import { serviceLiveNow } from '../mixing/measure/live/serviceLiveNow'
import { getPresentationState } from '../presentation/presentation-state'

/** A slide left on for this long was forgotten there, not a service. */
const FORGOTTEN_MS = 3 * 60 * 60 * 1000

/**
 * Whether the computer is needed for a service: something is on the
 * projector, or a stream or recording runs. What starts by itself (the song
 * updates, a scheduled backup) waits meanwhile.
 */
export function serviceInProgress(): boolean {
  if (serviceLiveNow()) return true
  const state = getPresentationState()
  return (
    toLiveContent(state).visible && Date.now() - state.updatedAt < FORGOTTEN_MS
  )
}
