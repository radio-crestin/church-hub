import { countdownOver } from './countdownOver'
import { isCountdownOver } from '../countdown/isCountdownOver'
import { lastCountdownOf } from '../countdown/lastCountdown'
import { startedCountdown } from '../countdown/startedCountdown'
import type { CountdownConfig, ShownCountdown } from '../countdown/types'

/**
 * A countdown coming over the slides: one whose moment passed (a time already
 * past, or its zero came while something else was shown) never shows, and
 * nothing happens for it any more.
 */
function coming(countdown: ShownCountdown): ShownCountdown {
  return !countdown.ended && isCountdownOver(countdown)
    ? { ...countdown, ended: 'stopped' }
    : countdown
}

/** Longer ago than this, a zero nobody saw (the screens were hidden) is missed. */
const MISSED_AFTER_MS = 60_000

/** The step's own countdown going on; one long past its zero is over. */
function goingOn(countdown: ShownCountdown): ShownCountdown {
  const missed = Date.now() - countdown.endsAt > MISSED_AFTER_MS
  return missed ? coming(countdown) : countdown
}

/**
 * The countdown over a presentation's step (`before`: the one with the content
 * it replaces). It goes on from step to step, and after something else was
 * shown for a moment; it starts anew when the operator comes from elsewhere to
 * the first step under it. Minutes only start there, a time of day counts
 * wherever the presentation is joined.
 */
export function stepCountdown(
  scheduleId: number,
  stepIndex: number,
  before: ShownCountdown | null,
): ShownCountdown | null {
  const covering = countdownOver(scheduleId, stepIndex)
  if (!covering) return null
  const { item, firstStepIndex } = covering
  if (before?.itemId === item.id) return goingOn(before)
  const config = item.itemConfig as CountdownConfig
  const last = stepIndex === firstStepIndex ? null : lastCountdownOf(item.id)
  if (last) return coming(last)
  return stepIndex === firstStepIndex || config.until === 'time'
    ? coming(startedCountdown(config, item.id))
    : null
}
