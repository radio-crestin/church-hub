import {
  type PresentationAutomation,
  presentationKey,
} from '../automations/providers/presentationKey'
import { recordRun } from '../automations/runs/recordRun'
import type { RunCause } from '../automations/types'
import { getScheduleById } from '../schedules/getSchedules'

/** Notes in Automations that a presentation started or stopped by itself. */
export function recordPresentationRun(
  automation: Exclude<PresentationAutomation, 'autoplay'>,
  id: number,
  cause: RunCause,
): void {
  recordRun({
    type: 'presentations',
    automations: [presentationKey(automation, id)],
    cause,
    result: {
      kind:
        automation === 'stop' ? 'presentationStopped' : 'presentationStarted',
      title: getScheduleById(id)?.title ?? '',
    },
  })
}
