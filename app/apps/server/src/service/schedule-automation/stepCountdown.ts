import { buildScheduleSteps } from './buildScheduleSteps'
import { coveringCountdown } from './coveringCountdown'
import { isCountdownOver } from '../countdown/isCountdownOver'
import { lastCountdownOf } from '../countdown/lastCountdown'
import { startedCountdown } from '../countdown/startedCountdown'
import type { CountdownConfig, ShownCountdown } from '../countdown/types'
import { flattenScheduleItems } from '../schedules/flattenScheduleItems'
import { getScheduleById } from '../schedules/getSchedules'

/** A new countdown over the slides; one to a time already past never shows. */
function fresh(config: CountdownConfig, itemId: number): ShownCountdown {
  const countdown = startedCountdown(config, itemId)
  return isCountdownOver(countdown)
    ? { ...countdown, ended: 'stopped' }
    : countdown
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
  const schedule = getScheduleById(scheduleId)
  if (!schedule) return null
  const covering = coveringCountdown(
    flattenScheduleItems(schedule.items),
    buildScheduleSteps(schedule.items),
    stepIndex,
  )
  if (!covering) return null
  const { item, firstStepIndex } = covering
  if (before?.itemId === item.id) return before
  const config = item.itemConfig as CountdownConfig
  if (stepIndex === firstStepIndex) return fresh(config, item.id)
  return (
    lastCountdownOf(item.id) ??
    (config.until === 'time' ? fresh(config, item.id) : null)
  )
}
