import { fromLiveState } from './fromLiveState'
import type { LiveState } from './types'
import { createLogger } from '../../utils/logger'
import { broadcastPresentationState } from '../../websocket'
import { replacePresentationState } from '../presentation/replacePresentationState'
import type { PresentationState } from '../presentation/types'

const logger = createLogger('live-sync')

let applying = false

/** Whether the state being sent to the screens is not to go to the church. */
export function isApplyingLiveState(): boolean {
  return applying
}

/** Sends a state to this device's screens and pages, and to no other device. */
export function broadcastHereOnly(state: PresentationState): void {
  applying = true
  try {
    broadcastPresentationState(state)
  } finally {
    applying = false
  }
}

/**
 * Shows another device's live state on this device's screens and pages:
 * written as this device's presentation state, then sent to them as any
 * change is. Its broadcast is not published back (isApplyingLiveState).
 */
export function applyLiveState(state: LiveState): void {
  broadcastHereOnly(replacePresentationState(fromLiveState(state)))
  logger.debug(
    `Applied a live state (${state.temporaryContent?.type ?? 'none'})`,
  )
}
