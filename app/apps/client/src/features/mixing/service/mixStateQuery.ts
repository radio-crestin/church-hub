import { queryOptions } from '@tanstack/react-query'

import { fetchMixState } from './fetchMixState'
import { MIX_STATE_QUERY_KEY } from '../constants'
import type { MixingStatus } from '../types'

/** Each console's strips on their own: one's are never shown while another is read. */
export const mixStateQuery = (console?: MixingStatus['console']) =>
  queryOptions({
    queryKey: [
      ...MIX_STATE_QUERY_KEY,
      console ? `${console.kind}:${console.host}:${console.port}` : null,
    ],
    queryFn: fetchMixState,
  })
