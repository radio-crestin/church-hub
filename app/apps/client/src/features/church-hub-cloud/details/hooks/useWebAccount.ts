import { useQuery } from '@tanstack/react-query'

import { fetchMemberChurches } from '~/features/public-app/service/webSignIn'
import { type AccountChurch, fromMemberChurch } from '../service/accountChurch'

export const webAccountQueryKey = ['cloud', 'web-account'] as const

export interface WebAccount {
  email: string
  churches: AccountChurch[]
}

/**
 * The web app's kept sign-in (its church menu's): the Google account and the churches
 * it opens; null when this browser isn't signed in.
 */
export function useWebAccount(enabled: boolean) {
  return useQuery({
    queryKey: webAccountQueryKey,
    queryFn: async (): Promise<WebAccount | null> => {
      try {
        const page = await fetchMemberChurches()
        return {
          email: page.email,
          churches: page.churches.map(fromMemberChurch),
        }
      } catch (error) {
        if (error instanceof Error && error.message === 'no_session') {
          return null
        }
        throw error
      }
    },
    enabled,
    retry: false,
  })
}
