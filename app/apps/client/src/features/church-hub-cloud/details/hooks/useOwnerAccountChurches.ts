import { useQuery } from '@tanstack/react-query'

import { fetchOwnerAccountChurches } from '../service/cloudDetailsApi'

/** The churches the owner signed in on this computer opens on the web app (only while signed in). */
export function useOwnerAccountChurches(signedIn: boolean) {
  return useQuery({
    queryKey: ['sync', 'owner', 'account-churches'],
    queryFn: fetchOwnerAccountChurches,
    enabled: signedIn,
    retry: false,
  })
}
