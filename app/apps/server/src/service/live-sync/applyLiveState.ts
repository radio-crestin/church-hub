import { fromLiveState } from './fromLiveState'
import type { LiveState } from './types'
import { createLogger } from '../../utils/logger'
import { broadcastPresentationState } from '../../websocket'
import { replacePresentationState } from '../presentation/replacePresentationState'

const logger = createLogger('live-sync')

let applying = false

/** Whether the state being sent to the screens came from another device. */
export function isApplyingLiveState(): boolean {
  return applying
}

/**
 * Shows another device's live state on this device's screens and pages:
 * written as this device's presentation state, then sent to them as any
 * change is. Its broadcast is not published back (isApplyingLiveState).
 */
export function applyLiveState(state: LiveState): void {
  const local = replacePresentationState(fromLiveState(state))
  applying = true
  try {
    broadcastPresentationState(local)
  } finally {
    applying = false
  }
  logger.debug(
    `Applied a live state (${state.temporaryContent?.type ?? 'none'})`,
  )
}
