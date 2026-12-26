import { shownCountdown } from './shownCountdown'
import { updatePresentationState } from '../presentation/presentation-state'

/**
 * A presentation starts from its beginning: the countdown it left on the
 * screens goes, so its next one starts anew. Nothing is sent: the first step
 * goes up right after.
 */
export function dropCountdown(): void {
  const shown = shownCountdown()
  if (!shown) return
  updatePresentationState({
    temporaryContent: { ...shown.content, countdown: null },
  })
}
