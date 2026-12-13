import { useQuery } from '@tanstack/react-query'

import type { SignInProvider } from '~/ui/sign-in'
import { fetchOwnerProviders } from '../service'

const GOOGLE_ONLY: SignInProvider[] = ['google']

/** Who this PC's sync service signs the owner in with; null while it is asked. */
export function useOwnerProviders(): SignInProvider[] | null {
  const { data, isError } = useQuery({
    queryKey: ['sync', 'owner-providers'],
    queryFn: fetchOwnerProviders,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
  if (isError) return GOOGLE_ONLY
  return data ?? null
}
