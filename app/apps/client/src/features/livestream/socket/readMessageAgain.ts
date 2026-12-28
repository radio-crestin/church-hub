import type { QueryClient } from '@tanstack/react-query'

import { TEMPLATE_KEY } from '../hooks/useMessageTemplate'

/** The church's message was changed, on this page or on another. */
export function readMessageAgain(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: TEMPLATE_KEY })
  void queryClient.invalidateQueries({ queryKey: ['livestream', 'message'] })
}
