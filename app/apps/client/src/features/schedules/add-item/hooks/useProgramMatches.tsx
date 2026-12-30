import { ListTree } from 'lucide-react'

import { useSchedules } from '../../hooks'
import { scheduleContains } from '../../utils/scheduleContains'
import { ProgramPreview } from '../components/ProgramPreview'
import type { AddItemMatch } from '../types'
import { matchesWords } from '../utils/matchesWords'

/** The presentations with what is typed in their name that can go in this one. */
export function useProgramMatches(
  typed: string,
  scheduleId: number,
  isOffered: boolean,
): AddItemMatch[] {
  const { data: schedules = [] } = useSchedules()
  if (!isOffered) return []
  return schedules
    .filter(
      ({ id, title }) =>
        matchesWords(typed, title) &&
        !scheduleContains(schedules, id, scheduleId),
    )
    .map(({ id, title }) => ({
      key: `program-${id}`,
      icon: ListTree,
      title,
      adds: { childScheduleId: id },
      preview: <ProgramPreview scheduleId={id} />,
    }))
}
