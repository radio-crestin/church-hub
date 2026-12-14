import { useQuery } from '@tanstack/react-query'

import { MIXING_SAFETY_QUERY_KEY } from '../constants'
import { fetchMixingSafety } from '../service/fetchMixingSafety'

/** The preacher's channel, which automation never turns down. */
export function useMixingSafety() {
  return useQuery({
    queryKey: MIXING_SAFETY_QUERY_KEY,
    queryFn: fetchMixingSafety,
  })
}
