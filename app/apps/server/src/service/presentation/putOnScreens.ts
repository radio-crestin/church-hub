import { createLogger } from '../../utils/logger'
import type { PresentationState } from './types'
import { broadcastPresentationState } from '../../websocket'
import { detectContentType, handleContentTypeChange } from '../livestream/obs'

const logger = createLogger('presentation')

/** Tells the screens what to show, and OBS when that is another kind. */
export function putOnScreens(state: PresentationState): void {
  broadcastPresentationState(state)
  handleContentTypeChange(detectContentType(state), state.isPresenting).catch(
    (error) => logger.warning(`OBS did not change its scene: ${error}`),
  )
}
