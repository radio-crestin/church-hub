import { useQuery } from '@tanstack/react-query'

import { playerStateQuery } from './playerStateQuery'

/**
 * How far the playing track is, in seconds. It changes several times a
 * second: read it in the smallest component that shows it.
 */
export function usePlayingTime(): number {
  const { data } = useQuery({
    ...playerStateQuery,
    select: (state) => state.currentTime,
  })
  return data ?? 0
}
