import { useQuery } from '@tanstack/react-query'

import { fetchRoutingUsers } from './fetchRoutingUsers'

/** What Church Hub relies on in the console's routing, read when In/Out opens (no polling). */
export function useRoutingUsers() {
  return useQuery({
    queryKey: ['mixing', 'routing', 'users'],
    queryFn: fetchRoutingUsers,
    retry: false,
    staleTime: 30_000,
  })
}
