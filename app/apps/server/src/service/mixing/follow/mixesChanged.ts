import { followService } from './followService'
import { emitMixingEvent } from '../mixingEvents'

/** Pages hear the mixes changed (`mixing_changed`, `what: mixes`), and the console follows. */
export function mixesChanged(reason: string): void {
  emitMixingEvent({ type: 'mixes' })
  void followService(reason)
}
