import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'

/** A page's HTML for its frame, read once per source (new data goes in as an event, not a reload). */
export function usePageHtml(id: string, key: string | null) {
  return useQuery({
    queryKey: agentQueryKey('pages', 'html', id, key),
    queryFn: () => callMixingTool<{ html: string }>('app_page_html', { id }),
    enabled: key !== null,
    staleTime: Number.POSITIVE_INFINITY,
    // The old page stays while a changed one loads: no blank frame.
    placeholderData: keepPreviousData,
  })
}
