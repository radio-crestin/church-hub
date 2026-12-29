import { useQuery } from '@tanstack/react-query'

import { useCanPresent } from '../../hooks/useCanPresent'
import { getWebPages } from '../service/webPagesApi'

export const WEB_PAGES_QUERY_KEY = ['web-pages']

/**
 * The open web pages and the ones used before, for who may present. The
 * server's `web_pages_changed` message has it read again.
 */
export function useWebPages() {
  return useQuery({
    queryKey: WEB_PAGES_QUERY_KEY,
    queryFn: getWebPages,
    enabled: useCanPresent(),
    staleTime: Number.POSITIVE_INFINITY,
  })
}
