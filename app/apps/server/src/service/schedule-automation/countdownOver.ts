import { buildScheduleSteps } from './buildScheduleSteps'
import { type CoveringCountdown, coveringCountdown } from './coveringCountdown'
import { flattenScheduleItems } from '../schedules/flattenScheduleItems'
import { getScheduleById } from '../schedules/getSchedules'

/** The countdown shown over a presentation's step, as it is saved now. */
export function countdownOver(
  scheduleId: number,
  stepIndex: number,
): CoveringCountdown | null {
  const schedule = getScheduleById(scheduleId)
  if (!schedule) return null
  return coveringCountdown(
    flattenScheduleItems(schedule.items),
    buildScheduleSteps(schedule.items),
    stepIndex,
  )
}
