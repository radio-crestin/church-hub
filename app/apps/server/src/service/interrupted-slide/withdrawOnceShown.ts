import { dismissInterruptedSlide } from './dismissInterruptedSlide'
import { isInterruptedSlideWaiting } from './interruptedRow'
import { onPresentationStateBroadcast } from '../../websocket'

/**
 * Once anything is on the screens again (the slide put back, another one, or
 * what a phone presented) the service goes on from there: the offer ends.
 */
export function withdrawOnceShown(): void {
  onPresentationStateBroadcast((state) => {
    if (isInterruptedSlideWaiting() && state.temporaryContent)
      dismissInterruptedSlide()
  })
}
