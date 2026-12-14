import { useQuery } from '@tanstack/react-query'

import { FOLLOW_STATUS_QUERY_KEY } from '../constants'
import { fetchFollowStatus } from '../service/fetchFollowStatus'

/** Whether the mix follows the service and which layers apply now. */
export function useFollowStatus() {
  return useQuery({
    queryKey: FOLLOW_STATUS_QUERY_KEY,
    queryFn: fetchFollowStatus,
    retry: false,
  })
}
