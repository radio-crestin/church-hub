import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { scheduleQuery } from '../hooks/useSchedule'
import { schedulesQuery } from '../hooks/useSchedules'
import { readSelectedScheduleId } from '../service/selectedSchedule'

/** What the Programe panel beside a page shows first: the list and the program picked. */
export function programsPanelLoads(): Promise<unknown>[] {
  const selectedId = readSelectedScheduleId()
  return [
    cacheQuery(schedulesQuery()),
    ...(selectedId ? [cacheQuery(scheduleQuery(selectedId))] : []),
  ]
}
