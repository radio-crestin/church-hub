import { queryOptions, useQuery } from '@tanstack/react-query'

import { getHlsStatus } from '../service/hlsApi'

/** Kept fresh by the `hls_status` WebSocket message (useLivestreamWebSocket). */
export const HLS_STATUS_KEY = ['livestream', 'hls', 'status'] as const

/** The latest stream's HLS upload. */
export const hlsStatusQuery = () =>
  queryOptions({ queryKey: HLS_STATUS_KEY, queryFn: getHlsStatus })

export function useHlsStatus() {
  return useQuery(hlsStatusQuery()).data
}
