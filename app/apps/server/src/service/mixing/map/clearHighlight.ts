import { mapState } from './mapState'
import { emitMixingEvent } from '../mixingEvents'

/** Takes the highlight off the screen. */
export function clearHighlight(): void {
  if (!mapState.current) return
  mapState.current = null
  emitMixingEvent({ type: 'map' })
}
