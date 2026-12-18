import { useQuery } from '@tanstack/react-query'

import { MIX_LOCATORS_QUERY_KEY } from '../constants'
import { fetchMixLocators } from '../service/mixLocators'

/** The Changes view's locators, oldest first; re-read on the `locators` ping. */
export function useMixLocators() {
  return useQuery({
    queryKey: MIX_LOCATORS_QUERY_KEY,
    queryFn: fetchMixLocators,
  })
}
