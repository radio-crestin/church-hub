import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { queueScheduleQuery } from '../hooks/useQueueSchedule'

/**
 * The control room's first screen: its queue. The preview's screen is the
 * one every page with a preview reads, already in by then.
 */
export function warmControlRoomPage(): Promise<void> {
  return warmFirstScreen([cacheQuery(queueScheduleQuery())])
}
