import type { ShownCountdown } from './types'
import { getPresentationState } from '../presentation/presentation-state'
import type { TemporaryContent } from '../presentation/types'

/** What the screens show and the countdown with it; null when none is. */
export function shownCountdown(): {
  content: TemporaryContent
  countdown: ShownCountdown
} | null {
  const content = getPresentationState().temporaryContent
  return content?.countdown ? { content, countdown: content.countdown } : null
}

/** Whether a countdown over a presentation's slides is still counting. */
export function countsOverSlides(): boolean {
  const countdown = shownCountdown()?.countdown
  return countdown?.config.display === 'over' && countdown.ended === null
}
