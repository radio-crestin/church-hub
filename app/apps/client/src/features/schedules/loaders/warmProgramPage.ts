import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { scheduleQuery } from '../hooks/useSchedule'
import { schedulesQuery } from '../hooks/useSchedules'

/** The Programs list's first screen. */
export function warmProgramsPage(): Promise<void> {
  return warmFirstScreen([cacheQuery(schedulesQuery())])
}

/** A program's first screen: its items. */
export function warmProgramPage(scheduleId: number): Promise<void> {
  return warmFirstScreen([cacheQuery(scheduleQuery(scheduleId))])
}
