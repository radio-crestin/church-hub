import { useQuery } from '@tanstack/react-query'

import { AUTOMATIONS_LIST_KEY } from '../constants'
import { fetchAutomations } from '../service/fetchAutomations'

/** Everything Church Hub does by itself, kept fresh by the `automations_changed` ping (no polling). */
export function useAutomations(enabled = true) {
  return useQuery({
    queryKey: AUTOMATIONS_LIST_KEY,
    queryFn: fetchAutomations,
    enabled,
  })
}
