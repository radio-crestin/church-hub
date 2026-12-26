import { flattenScheduleItems } from '../schedules/flattenScheduleItems'
import { getScheduleById } from '../schedules/getSchedules'

/** The time a presentation's first countdown counts to; null without one. */
export function countsToTime(scheduleId: number): string | null {
  const schedule = getScheduleById(scheduleId)
  if (!schedule) return null
  for (const item of flattenScheduleItems(schedule.items)) {
    if (item.itemType !== 'countdown' || item.skipped) continue
    const { itemConfig } = item
    if (itemConfig && 'until' in itemConfig && itemConfig.until === 'time') {
      return itemConfig.time
    }
  }
  return null
}
