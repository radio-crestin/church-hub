import { useQuery } from '@tanstack/react-query'

import type { BibleLanguage } from '../service/radioCrestinBible'
import { readBible } from '../service/readBible'

/** Radio Crestin's Bible in `language`, read once per session. */
export function useBible(language: BibleLanguage) {
  return useQuery({
    queryKey: ['radio-crestin-bible', language],
    queryFn: () => readBible(language),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}
