import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { Band } from '../types'

/** Puts a performer in a band or takes them out: performer_set with every band they are in, from the bands' members. */
export function useToggleMember(band: Band, bands: Band[]) {
  const action = useMixingToolAction<{ id: string; bandIds: string[] }>(
    'performers',
    'performer_set',
  )
  return {
    ...action,
    toggle: (performerId: string) => {
      const others = bands
        .filter((b) => b.id !== band.id && b.memberIds.includes(performerId))
        .map((b) => b.id)
      action.mutate({
        id: performerId,
        bandIds: band.memberIds.includes(performerId)
          ? others
          : [...others, band.id],
      })
    },
  }
}
