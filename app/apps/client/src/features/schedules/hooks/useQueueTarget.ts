import { useTranslation } from 'react-i18next'

import { useQueueSchedule } from './useQueueSchedule'
import { useRunningProgramId } from './useRunningProgramId'
import { useSchedule } from './useSchedule'

/**
 * What the control room fills: the queue or, while a program runs, that
 * program; null until the queue is known.
 */
export function useQueueTarget() {
  const { t } = useTranslation('schedules')
  const { data: queue } = useQueueSchedule()
  const runningId = useRunningProgramId(queue?.id ?? null)
  const { data: running } = useSchedule(runningId ?? undefined)
  if (!queue) return null

  const program = runningId !== null && running ? running : null
  return {
    queue,
    program,
    id: program?.id ?? queue.id,
    title: program?.title ?? t('queue.title'),
  }
}
