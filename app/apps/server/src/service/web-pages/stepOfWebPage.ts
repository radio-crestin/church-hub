import { findOpenWebPage } from './openWebPages'
import type { WebPageStep } from './types'
import { buildScheduleSteps } from '../schedule-automation/buildScheduleSteps'
import { getScheduleById } from '../schedules/getSchedules'

/**
 * Where a page got ready from a presentation stands in it now: shown from
 * there, it is that presentation's step, and Next goes on after it.
 */
export function stepOfWebPage(id: string): WebPageStep {
  const { itemId, scheduleId } = findOpenWebPage(id)?.page ?? {}
  const schedule = scheduleId ? getScheduleById(scheduleId) : null
  if (!schedule) return {}
  const scheduleItemIndex = buildScheduleSteps(schedule.items).findIndex(
    ({ item }) => item.id === itemId,
  )
  return scheduleItemIndex < 0
    ? {}
    : { scheduleId: schedule.id, scheduleItemIndex }
}
