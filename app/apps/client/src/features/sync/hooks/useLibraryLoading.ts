import { useQuery } from '@tanstack/react-query'

/**
 * What the app's database still fills in behind its pages (the server's
 * libraryLoading.ts): the church's library on a browser's first sync, the
 * Bible on its seed. Set only by the `library_loading` WebSocket event.
 */
export interface LibraryLoading {
  church: boolean
  bible: boolean
}

export const libraryLoadingQueryKey = ['libraryLoading'] as const

const NOTHING_LOADING: LibraryLoading = { church: false, bible: false }

export function useLibraryLoading(): LibraryLoading {
  // Never fetched (nor refetched by an invalidation): the event sets it.
  const { data } = useQuery({
    queryKey: libraryLoadingQueryKey,
    queryFn: () => NOTHING_LOADING,
    initialData: NOTHING_LOADING,
    enabled: false,
  })
  return data
}
