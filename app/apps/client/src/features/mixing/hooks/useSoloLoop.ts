import { useQuery } from '@tanstack/react-query'

import { SOLO_LOOP_QUERY_KEY } from '../constants'
import { fetchSoloLoop } from '../service/fetchSoloLoop'

/** The chosen console's solo loop and whether it is safe, read while a console is connected. */
export function useSoloLoop(connected: boolean) {
  return useQuery({
    queryKey: SOLO_LOOP_QUERY_KEY,
    queryFn: fetchSoloLoop,
    enabled: connected,
  })
}
