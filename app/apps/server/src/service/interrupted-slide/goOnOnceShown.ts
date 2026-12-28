import {
  forgetInterruptedSlide,
  isInterruptedSlideWaiting,
} from './interruptedRow'
import { onPresentationStateBroadcast } from '../../websocket'

/**
 * Once anything is on the screens again, here or from a phone, the service
 * goes on from there: it is interrupted no more.
 */
export function goOnOnceShown(): void {
  onPresentationStateBroadcast((state) => {
    if (isInterruptedSlideWaiting() && state.temporaryContent)
      forgetInterruptedSlide()
  })
}
