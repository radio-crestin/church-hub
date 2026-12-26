import { type QueryClient, queryOptions, useQuery } from '@tanstack/react-query'

import {
  getMovingBackgrounds,
  type MovingBackgroundState,
} from '../service/movingBackgrounds'

export const movingBackgroundsQuery = queryOptions({
  queryKey: ['moving-backgrounds'],
  queryFn: getMovingBackgrounds,
  // The socket tells of every change (applyMovingBackground).
  staleTime: Number.POSITIVE_INFINITY,
})

/**
 * Where a moving background is, live while it downloads; undefined for null,
 * and in the web app, which plays them from the hub.
 */
export function useMovingBackground(name: string | null) {
  return useQuery({
    ...movingBackgroundsQuery,
    enabled: name !== null,
    select: (all) => all.find((one) => one.name === name),
  }).data
}

/** One went on, on the church PC (`moving_background`). */
export function applyMovingBackground(
  queryClient: QueryClient,
  state: MovingBackgroundState,
): void {
  queryClient.setQueryData(movingBackgroundsQuery.queryKey, (all) =>
    all?.map((one) => (one.name === state.name ? state : one)),
  )
}
