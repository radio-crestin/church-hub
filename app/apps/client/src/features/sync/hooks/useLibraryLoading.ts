import { useQuery } from '@tanstack/react-query'

import {
  getLibraryLoading,
  type LibraryLoading,
} from '../service/getLibraryLoading'

export type { LibraryLoading }

/** Set at once by the `library_loading` WebSocket event, too. */
export const libraryLoadingQueryKey = ['libraryLoading'] as const

const NOTHING_LOADING: LibraryLoading = {
  church: false,
  songs: false,
  bible: false,
  isStuck: false,
}

/**
 * What the app's database still fills in behind its pages: read once, then
 * kept by the event (it changes a few times in a database's life). Null
 * until the first answer (a failed read counts as nothing loading).
 */
export function useLibraryLoadingKnown(): LibraryLoading | null {
  const { data, isError } = useQuery({
    queryKey: libraryLoadingQueryKey,
    queryFn: getLibraryLoading,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
  return data ?? (isError ? NOTHING_LOADING : null)
}

/** What the database still fills in; nothing until it is known. */
export const useLibraryLoading = (): LibraryLoading =>
  useLibraryLoadingKnown() ?? NOTHING_LOADING
