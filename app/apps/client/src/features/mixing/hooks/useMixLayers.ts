import { useQuery } from '@tanstack/react-query'

import { MIX_LAYERS_QUERY_KEY } from '../constants'
import { fetchMixLayers } from '../service/fetchMixLayers'

/** The default mix and its overrides, kept fresh by the `mixing_changed` ping. */
export function useMixLayers() {
  return useQuery({ queryKey: MIX_LAYERS_QUERY_KEY, queryFn: fetchMixLayers })
}
