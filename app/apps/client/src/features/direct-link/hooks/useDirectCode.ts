import { useQuery } from '@tanstack/react-query'

import { makeDirectCode } from '../service/directSignInApi'

/** A new code well before the one shown stops working. */
const RENEW_MS = 8 * 60_000

/** The church network's code for a user, kept fresh while it is on screen. */
export function useDirectCode(userId: number, isShown: boolean) {
  const { data } = useQuery({
    queryKey: ['direct-code', userId],
    queryFn: () => makeDirectCode(userId),
    enabled: isShown,
    staleTime: RENEW_MS,
    gcTime: 0,
    refetchInterval: RENEW_MS,
  })
  return data?.code ?? null
}
