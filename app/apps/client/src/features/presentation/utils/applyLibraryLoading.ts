import type { QueryClient } from '@tanstack/react-query'

import {
  type LibraryLoading,
  libraryLoadingQueryKey,
} from '~/features/sync/hooks/useLibraryLoading'

/**
 * Keeps what the database still fills in (the `library_loading` event), and
 * once a part of it arrived (the church's library, the song library, the
 * Bible) loads every page's data again: it is in all of them (songs,
 * programs, users, settings).
 */
export function applyLibraryLoading(
  queryClient: QueryClient,
  loading: LibraryLoading,
): void {
  const before = queryClient.getQueryData<LibraryLoading>(
    libraryLoadingQueryKey,
  )
  queryClient.setQueryData(libraryLoadingQueryKey, loading)
  const arrived = (['church', 'songs', 'bible'] as const).some(
    (part) => before?.[part] && !loading[part],
  )
  if (!arrived) return
  void queryClient.cancelQueries().then(() => queryClient.invalidateQueries())
}
