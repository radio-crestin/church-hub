import { buildScheduleSteps, type ScheduleStep } from './buildScheduleSteps'
import { getScheduleById } from '../schedules/getSchedules'

/** A presentation's step by its position; null when there is none. */
export function stepAt(
  scheduleId: number,
  stepIndex: number,
): ScheduleStep | null {
  const schedule = getScheduleById(scheduleId)
  return (schedule && buildScheduleSteps(schedule.items)[stepIndex]) || null
}
