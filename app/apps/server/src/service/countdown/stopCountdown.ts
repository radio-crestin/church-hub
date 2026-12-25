import { saveCountdown } from './saveCountdown'
import { shownCountdown } from './shownCountdown'
import { broadcastPresentationState } from '../../websocket'
import {
  clearTemporaryContent,
  getPresentationState,
} from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'
import { stopScheduleAutomation } from '../schedule-automation'

/**
 * Takes the countdown off the screens, with nothing in its place: a slide of
 * its own leaves them empty (its presentation stops); one over the slides
 * goes away and they go on.
 */
export function stopCountdown(): PresentationState {
  const shown = shownCountdown()
  if (!shown) return getPresentationState()
  const { config, ended } = shown.countdown
  if (config.display === 'over') {
    return saveCountdown({ ...shown.countdown, ended: 'stopped' })
  }
  // Its message is on the screens by now, or it keeps 00:00.
  if (ended && config.atZero !== 'stay') return getPresentationState()
  stopScheduleAutomation('its countdown was stopped', { clear: false })
  const state = clearTemporaryContent()
  broadcastPresentationState(state)
  return state
}
