import { useMemo } from 'react'

import { useProgramProposals } from './useProgramProposals'

/** One program's proposals: those waiting, and the answered ones. */
export function useScheduleProposals(scheduleId: number) {
  const { data } = useProgramProposals()
  return useMemo(() => {
    const mine = (data ?? []).filter((p) => p.scheduleId === scheduleId)
    return {
      waiting: mine.filter((p) => p.state === 'waiting'),
      answered: mine.filter((p) => p.state !== 'waiting'),
    }
  }, [data, scheduleId])
}
