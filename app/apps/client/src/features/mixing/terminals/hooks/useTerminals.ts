import { useQuery } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { TERMINALS_QUERY_KEY } from '../constants'
import type { TerminalList } from '../types'

/** The terminals, read again when the server says they changed (`mixing_changed` › terminals): no polling. */
export function useTerminals(enabled: boolean) {
  return useQuery({
    queryKey: TERMINALS_QUERY_KEY,
    queryFn: () => mixingRequest<TerminalList>('terminals'),
    enabled,
  })
}
