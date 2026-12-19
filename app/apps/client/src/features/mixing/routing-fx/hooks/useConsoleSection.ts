import { useQuery } from '@tanstack/react-query'

import { MIX_PARAMS_QUERY_KEY } from '../../constants'
import type { MixParamInfo } from '../../types'
import { withPendingParams } from '../../utils/pendingMixValues'
import { fetchConsoleSection } from '../service/fetchConsoleSection'

/**
 * The console's own parameters under `sections` while shown, as `console`
 * targets (their `param` is the address). Kept fresh by the `mixing_changed`
 * ping for `console`, which this key sits under, with the values still being
 * sent on top.
 */
export function useConsoleSection(sections: readonly string[]) {
  return useQuery({
    queryKey: [...MIX_PARAMS_QUERY_KEY, 'console', ...sections],
    queryFn: () => fetchConsoleSection(sections),
    select: withPendingParams,
    retry: false,
  })
}

/** One parameter of a section's answer by its address. */
export function byAddress(
  params: MixParamInfo[] | undefined,
  address: string,
): MixParamInfo | undefined {
  return params?.find((info) => info.address === address)
}
