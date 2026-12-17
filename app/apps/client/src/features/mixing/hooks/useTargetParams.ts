import { useQuery } from '@tanstack/react-query'

import { MIX_PARAMS_QUERY_KEY } from '../constants'
import { fetchTargetParams } from '../service/fetchTargetParams'
import type { MixTarget } from '../types'
import { mixTargetKey } from '../utils/mixValueKey'
import { withPendingParams } from '../utils/pendingMixValues'

/** A block's parameters while it is shown, kept fresh by the `mixing_changed` ping for that block, with the values still being sent on top. */
export function useTargetParams(target: MixTarget | null) {
  const key = target ? mixTargetKey(target) : ''
  return useQuery({
    queryKey: [...MIX_PARAMS_QUERY_KEY, key],
    queryFn: () => fetchTargetParams(key),
    select: withPendingParams,
    enabled: target !== null,
    retry: false,
  })
}
