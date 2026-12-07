import { useQuery } from '@tanstack/react-query'

import { fetchOwnerAccountChurches } from '../service/cloudDetailsApi'

/**
 * The churches the owner signed in on this computer opens on the web app
 * (only while signed in, and only to the owner: anyone else gets none).
 * Kept per user, so another user here never sees the owner's.
 */
export function useOwnerAccountChurches(
  signedIn: boolean,
  userId: number | null,
) {
  return useQuery({
    queryKey: ['sync', 'owner', 'account-churches', userId],
    queryFn: fetchOwnerAccountChurches,
    enabled: signedIn,
    retry: false,
  })
}
