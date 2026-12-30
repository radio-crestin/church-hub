import { useQuery } from '@tanstack/react-query'

import { agentQueryKey } from '../constants'
import { readMixingTool } from '../service/readMixingTool'
import type { AgentPageSource } from '../types'

/** One page with its source and data; re-read when the agent changes it (the `pages` ping names it). */
export function usePage(id: string) {
  return useQuery({
    queryKey: agentQueryKey('pages', 'page', id),
    queryFn: () => readMixingTool<AgentPageSource>('page_read', { id }),
  })
}
