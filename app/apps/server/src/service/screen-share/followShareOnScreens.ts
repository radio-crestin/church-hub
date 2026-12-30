import { shareMjpeg } from './mjpeg-stream'
import { shareRelay } from './relay'
import { isScreenShareActive } from './session'
import { onPresentationStateBroadcast } from '../../websocket'
import { getPresentationState } from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'

/** Whether the screens show the share now: it runs, and nobody hid it. */
export function isShareOnScreens(
  state: PresentationState = getPresentationState(),
): boolean {
  return (
    isScreenShareActive() &&
    state.isPresenting &&
    !state.isHidden &&
    state.temporaryContent?.type === 'screen_share'
  )
}

/** Hidden while it runs: what its sharer sends meanwhile is nobody else's. */
let hidden = false

function followScreens(state: PresentationState) {
  if (!isShareOnScreens(state)) {
    hidden = isScreenShareActive()
    shareRelay.closeGuests()
    shareMjpeg.closeMjpegGuests()
    return
  }
  // Shown again, it begins with what is on it now.
  if (hidden) shareMjpeg.forgetFrame()
  hidden = false
}

/**
 * Hidden, or replaced, the share closes for who may see it only while it is
 * on the screens (a livestream screen in OBS on another computer). Once, as
 * the server starts.
 */
export function startShareOnScreens() {
  onPresentationStateBroadcast(followScreens)
}
