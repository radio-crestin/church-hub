import { useQuery } from '@tanstack/react-query'

import { MIXERS_QUERY_KEY } from '../../constants'
import { fetchMixers } from '../service/mixerConfigurations'

/** The consoles and the virtual mixer with their configurations, kept fresh by the `mixing_changed` ping (no polling). */
export function useMixers(enabled = true) {
  return useQuery({
    queryKey: MIXERS_QUERY_KEY,
    queryFn: fetchMixers,
    enabled,
  })
}
