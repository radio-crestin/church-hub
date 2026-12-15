import { useQuery } from '@tanstack/react-query'

import { MIXING_QUERY_KEY } from '../constants'
import { fetchConsoleSettings } from '../service/fetchConsoleSettings'

/** A part of the console's settings while it is shown, kept fresh by the `mixing_changed` ping. */
export function useConsoleSettings(prefix: string, enabled: boolean) {
  return useQuery({
    queryKey: [...MIXING_QUERY_KEY, 'settings', prefix],
    queryFn: () => fetchConsoleSettings(prefix),
    enabled,
    retry: false,
  })
}
