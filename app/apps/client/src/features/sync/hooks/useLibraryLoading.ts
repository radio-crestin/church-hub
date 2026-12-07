import { useQuery } from '@tanstack/react-query'

import {
  getLibraryLoading,
  type LibraryLoading,
} from '../service/getLibraryLoading'

export type { LibraryLoading }

/** Set at once by the `library_loading` WebSocket event, too. */
export const libraryLoadingQueryKey = ['libraryLoading'] as const

const NOTHING_LOADING: LibraryLoading = { church: false, bible: false }

/**
 * What the app's database still fills in behind its pages: read once, then
 * kept by the event (it changes a few times in a database's life).
 */
export function useLibraryLoading(): LibraryLoading {
  const { data } = useQuery({
    queryKey: libraryLoadingQueryKey,
    queryFn: getLibraryLoading,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
  return data ?? NOTHING_LOADING
}
