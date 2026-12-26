import { shownCountdown } from './shownCountdown'
import type { ShownCountdown } from './types'
import { broadcastPresentationState } from '../../websocket'
import {
  getPresentationState,
  updatePresentationState,
} from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'

/** Changes the countdown on the screens, whatever it is shown with. */
export function saveCountdown(countdown: ShownCountdown): PresentationState {
  const shown = shownCountdown()
  if (!shown) return getPresentationState()
  const state = updatePresentationState({
    temporaryContent: { ...shown.content, countdown },
  })
  broadcastPresentationState(state)
  return state
}
