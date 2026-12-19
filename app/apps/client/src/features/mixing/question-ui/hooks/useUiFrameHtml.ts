import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'

/** An agent-made component's frame HTML, fetched once it is first on screen; a hash never changes, so neither does its HTML. */
export function useUiFrameHtml(hash: string, enabled: boolean) {
  return useQuery({
    queryKey: ['mixing', 'question-ui', 'html', hash],
    queryFn: () => callMixingTool<{ html: string }>('app_ui_html', { hash }),
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}
