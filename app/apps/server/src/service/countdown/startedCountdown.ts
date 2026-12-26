import { goalMoment } from './goalMoment'
import type { CountdownConfig, ShownCountdown } from './types'

/** A countdown starting now, for the content it goes up with. */
export function startedCountdown(
  config: CountdownConfig,
  itemId: number | null,
): ShownCountdown {
  return {
    itemId,
    config,
    endsAt: goalMoment(config),
    pausedMs: null,
    ended: null,
  }
}
