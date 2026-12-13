import { idByUuid } from '../sync/records/idByUuid'

/** This device's program for the church's one with that uuid; null when absent. */
export function findScheduleByUuid(
  uuid: string,
): { scheduleId: number } | null {
  const scheduleId = idByUuid('schedules', uuid)
  return scheduleId ? { scheduleId } : null
}
