import { useQuery } from '@tanstack/react-query'

import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingRequest } from '../../service/mixingRequest'
import { TERMINALS_QUERY_KEY } from '../constants'
import type { TerminalList } from '../types'

/** The terminals, read again when the server says they changed (`mixing_changed` › terminals): no polling. */
export function useTerminals(enabled: boolean) {
  return useQuery({
    queryKey: TERMINALS_QUERY_KEY,
    queryFn: () => mixingRequest<TerminalList>('terminals'),
    enabled,
    // Refused (another device, other devices off): asking again won't change it.
    retry: (count, error) =>
      !(error instanceof MixingRequestError && error.status === 403) &&
      count < 3,
  })
}
