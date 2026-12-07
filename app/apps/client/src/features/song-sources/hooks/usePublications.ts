import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  getPublications,
  publishCategory,
  syncPublication,
  unpublish,
} from '../service/songSourcesSettingsApi'
import type { Publication } from '../types'

const PUBLICATIONS_KEY = ['song-sources', 'publications'] as const
/** How often the list is read again while one uploads in the background. */
const WHILE_SYNCING_MS = 1_000

/** The published categories; read again every second while one uploads. */
export function usePublications() {
  return useQuery({
    queryKey: PUBLICATIONS_KEY,
    queryFn: getPublications,
    refetchInterval: (query) =>
      query.state.data?.some((publication) => publication.syncing)
        ? WHILE_SYNCING_MS
        : false,
  })
}

/** A publication change; each answers with the full, current list. */
function usePublicationMutation<T>(
  mutationFn: (arg: T) => Promise<Publication[]>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (list) => queryClient.setQueryData(PUBLICATIONS_KEY, list),
    // A failed upload is recorded on the publication; show it.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: PUBLICATIONS_KEY }),
  })
}

export const usePublishCategory = () => usePublicationMutation(publishCategory)
export const useSyncPublication = () => usePublicationMutation(syncPublication)
export const useUnpublish = () => usePublicationMutation(unpublish)
