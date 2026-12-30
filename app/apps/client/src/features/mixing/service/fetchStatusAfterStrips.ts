import type { QueryClient } from '@tanstack/react-query'

import { fetchMixingStatus } from './fetchMixingStatus'
import { mixStateQuery } from './mixStateQuery'
import { MIX_PARAMS_QUERY_KEY, MIXING_STATUS_QUERY_KEY } from '../constants'
import type { MixingStatus } from '../types'

/**
 * The console's connection. One that is back is told only once its strips are
 * here, for that frees the faders: they never move from where they stood
 * before. Its blocks' parameters from before are dropped, and read as shown.
 */
export async function fetchStatusAfterStrips(
  queryClient: QueryClient,
): Promise<MixingStatus> {
  const before = queryClient.getQueryData<MixingStatus>(MIXING_STATUS_QUERY_KEY)
  const status = await fetchMixingStatus()
  if (before && before.state !== 'connected' && status.state === 'connected') {
    await queryClient.fetchQuery(mixStateQuery(status.console))
    void queryClient.resetQueries({ queryKey: MIX_PARAMS_QUERY_KEY })
  }
  return status
}
