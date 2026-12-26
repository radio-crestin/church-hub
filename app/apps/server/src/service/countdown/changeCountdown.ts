import { goalMoment } from './goalMoment'
import { saveCountdown } from './saveCountdown'
import { shownCountdown } from './shownCountdown'
import type { CountdownConfig, CountdownGoal, ShownCountdown } from './types'
import type { PresentationState } from '../presentation/types'

export function sameGoal(a: CountdownGoal, b: CountdownGoal): boolean {
  if (a.until === 'time') return b.until === 'time' && a.time === b.time
  return b.until === 'minutes' && a.minutes === b.minutes
}

/** The time left moved by `ms`; never below zero. */
function movedBy(countdown: ShownCountdown, ms: number): ShownCountdown {
  if (countdown.pausedMs !== null) {
    return { ...countdown, pausedMs: Math.max(0, countdown.pausedMs + ms) }
  }
  return { ...countdown, endsAt: Math.max(Date.now(), countdown.endsAt + ms) }
}

function paused(countdown: ShownCountdown, pause: boolean): ShownCountdown {
  const now = Date.now()
  if (pause === (countdown.pausedMs !== null)) return countdown
  return pause
    ? { ...countdown, pausedMs: Math.max(0, countdown.endsAt - now) }
    : { ...countdown, endsAt: now + (countdown.pausedMs ?? 0), pausedMs: null }
}

/** New settings: another time or other minutes start it again, the rest keeps its time. */
function configured(
  countdown: ShownCountdown,
  config: CountdownConfig,
): ShownCountdown {
  if (sameGoal(countdown.config, config)) return { ...countdown, config }
  return { ...countdown, config, endsAt: goalMoment(config), pausedMs: null }
}

export interface CountdownChange {
  config?: CountdownConfig
  paused?: boolean
  addSeconds?: number
}

/** Changes the running countdown on the screens; null when none runs. */
export function changeCountdown(
  change: CountdownChange,
): PresentationState | null {
  let countdown = shownCountdown()?.countdown
  if (!countdown || countdown.ended) return null
  if (change.config) {
    // Where it is shown is its item's: the slides around it depend on it.
    const { display } = countdown.config
    countdown = configured(countdown, { ...change.config, display })
  }
  if (change.addSeconds)
    countdown = movedBy(countdown, change.addSeconds * 1000)
  if (change.paused !== undefined) countdown = paused(countdown, change.paused)
  return saveCountdown(countdown)
}
