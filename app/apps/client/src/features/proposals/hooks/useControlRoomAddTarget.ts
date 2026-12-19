import { useLiveScheduleItemId } from '~/features/schedules/hooks/useLiveScheduleItemId'
import { useQueueSchedule } from '~/features/schedules/hooks/useQueueSchedule'
import { useRunningProgramId } from '~/features/schedules/hooks/useRunningProgramId'

/**
 * Where the control room adds an item: the program running, else the queue,
 * right after the step on the screens (as its Add menu does by default).
 */
export function useControlRoomAddTarget(): {
  scheduleId: number
  afterItemId?: number
  /** A presentation runs: it, not the queue, gets the item. */
  isProgram: boolean
} | null {
  const { data: queue } = useQueueSchedule()
  const runningId = useRunningProgramId(queue?.id ?? null)
  const scheduleId = runningId ?? queue?.id ?? null
  const liveItemId = useLiveScheduleItemId(scheduleId)
  if (scheduleId === null) return null
  return {
    scheduleId,
    afterItemId: liveItemId ?? undefined,
    isProgram: runningId !== null,
  }
}
