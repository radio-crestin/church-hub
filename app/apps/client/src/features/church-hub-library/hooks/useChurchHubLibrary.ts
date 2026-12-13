import { useQuery } from '@tanstack/react-query'

import { readChurchHubLibrary } from '../service/readChurchHubLibrary'

/** Church Hub's library, read once per session (a failure tries again on "Try again"). */
export function useChurchHubLibrary() {
  return useQuery({
    queryKey: ['church-hub-library'],
    queryFn: readChurchHubLibrary,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}
