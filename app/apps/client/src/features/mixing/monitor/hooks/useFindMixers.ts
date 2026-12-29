import { useQuery } from '@tanstack/react-query'

import { fetchSavedConsoles } from '../../service/fetchSavedConsoles'
import { findMixers } from '../service/findMixers'

/**
 * Looks for the mixers that answer now, about 1.5 s, each time a page that
 * needs one opens. Kept out of Mixing's queries: a ping there must not
 * search the network again.
 */
export function useFindMixers(enabled: boolean) {
  return useQuery({
    queryKey: ['monitor-find-mixers'],
    queryFn: async () => {
      const { consoles: saved } = await fetchSavedConsoles()
      return {
        mixers: await findMixers(saved),
        savedNames: saved
          .filter((c) => c.kind !== 'practice')
          .map((c) => c.name),
      }
    },
    enabled,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
}
