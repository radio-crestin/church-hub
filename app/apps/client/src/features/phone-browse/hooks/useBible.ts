import { useQuery } from '@tanstack/react-query'

import { type BibleLanguage, fetchBibleXml } from '../service/radioCrestinBible'
import { parseBibleXml } from '../utils/parseBibleXml'

/** Radio Crestin's Bible in `language`, read once per session. */
export function useBible(language: BibleLanguage) {
  return useQuery({
    queryKey: ['radio-crestin-bible', language],
    queryFn: async () => parseBibleXml(await fetchBibleXml(language)),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}
