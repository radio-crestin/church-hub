import { queryOptions, useQuery } from '@tanstack/react-query'

import { MIXING_STATUS_QUERY_KEY } from '../constants'
import { fetchMixingStatus } from '../service/fetchMixingStatus'

export const mixingStatusQuery = () =>
  queryOptions({
    queryKey: MIXING_STATUS_QUERY_KEY,
    queryFn: fetchMixingStatus,
  })

/** The console's connection, kept fresh by the `mixing_changed` ping. */
export function useMixingStatus(enabled = true) {
  return useQuery({ ...mixingStatusQuery(), enabled })
}
