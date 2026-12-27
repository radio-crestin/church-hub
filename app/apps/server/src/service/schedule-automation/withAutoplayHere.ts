import { mayRun } from '../automations/gate/mayRun'
import { presentationKey } from '../automations/providers/presentationKey'
import type { ScheduleWithItems } from '../schedules/types'

/** A presentation as it runs on this computer: without its autoplay while that is off or paused in Automations. */
export const withAutoplayHere = (
  schedule: ScheduleWithItems,
): ScheduleWithItems =>
  mayRun('presentations', presentationKey('autoplay', schedule.id))
    ? schedule
    : {
        ...schedule,
        automation: { ...schedule.automation, autoplaySeconds: null },
      }
