import { changeCountdown, sameGoal } from './changeCountdown'
import { dropCountdown } from './dropCountdown'
import { lastCountdownOf, rememberCountdown } from './lastCountdown'
import { saveCountdown } from './saveCountdown'
import { shownCountdown } from './shownCountdown'
import { startedCountdown } from './startedCountdown'
import type { CountdownConfig } from './types'

/**
 * A presentation's countdown was edited: the one running changes with it. One
 * that ended over the slides counts again to its new time, over the slide
 * still on the screens or, where its message took their place, from the next
 * slide shown. One off the screens for a moment comes back as it is set now.
 */
export function applyItemEdit(itemId: number, config: CountdownConfig): void {
  const shown = shownCountdown()?.countdown
  if (shown?.itemId !== itemId) {
    const last = lastCountdownOf(itemId)
    if (!last) return
    const goesOn =
      sameGoal(last.config, config) && last.config.display === config.display
    rememberCountdown(goesOn ? { ...last, config } : null)
    return
  }
  if (!shown.ended) {
    changeCountdown({ config })
    return
  }
  const isOver = [shown.config, config].every((c) => c.display === 'over')
  if (!isOver || sameGoal(shown.config, config)) return
  if (shown.ended === 'zero' && shown.config.atZero === 'message') {
    dropCountdown()
    rememberCountdown(null)
  } else {
    saveCountdown(startedCountdown(config, itemId))
  }
}
