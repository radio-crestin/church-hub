import { QueryClient } from '@tanstack/react-query'

/** The sign-in page's queries (its lists and searches): one cache for the page. */
export const loginQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})
