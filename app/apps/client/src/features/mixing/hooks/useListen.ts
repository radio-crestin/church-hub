import { useQuery } from '@tanstack/react-query'

import { LISTEN_QUERY_KEY } from '../constants'
import { fetchListen } from '../service/fetchListen'

/** What is being listened to on the phones, kept fresh by the `mixing_changed` ping. */
export function useListen() {
  return useQuery({ queryKey: LISTEN_QUERY_KEY, queryFn: fetchListen })
}
