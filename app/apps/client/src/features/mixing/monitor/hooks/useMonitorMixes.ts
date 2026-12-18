import { useQuery } from '@tanstack/react-query'

import { MONITOR_QUERY_KEY } from '../../constants'
import { fetchMonitor } from '../service/fetchMonitor'

/** Monitor audio's mixes, kept fresh by the `monitor` ping. */
export function useMonitorMixes() {
  return useQuery({
    queryKey: MONITOR_QUERY_KEY,
    queryFn: fetchMonitor,
    retry: false,
  })
}
