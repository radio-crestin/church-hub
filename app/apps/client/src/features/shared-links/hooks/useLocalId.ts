import {
  type QueryState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { useLibraryLoadingKnown } from '~/features/sync'
import { findLocalId, type LinkedKind } from '../service/findLocalId'
import { isSyncUuid } from '../utils/isSyncUuid'

export type LocalId =
  | { state: 'found'; id: number }
  | { state: 'looking' }
  | { state: 'missing' }

const LOOK_AGAIN_MS = 2000
/** Once the library is in, the looks before "not on this device" (a fresh change may still be on its way). */
const LOOKS_AFTER_LIBRARY = 5
/** Two minutes of looking at most. */
const MAX_LOOKS = 60

export const localIdQueryKey = (kind: LinkedKind, uuid: string) =>
  ['local-id', kind, uuid] as const

/** How many answers the lookup has had: found, not found, or failed. */
const looksOf = (state: QueryState | undefined) =>
  (state?.dataUpdateCount ?? 0) + (state?.errorUpdateCount ?? 0)

/**
 * The item an address names, in this database: its own id as is
 * (`/songs/12`), or the church's uuid looked up (`/songs/<uuid>`), looked
 * for again while the library still arrives and for a few seconds after.
 */
export function useLocalId(kind: LinkedKind, param: string): LocalId {
  const byUuid = isSyncUuid(param)
  const queryClient = useQueryClient()
  const loading = useLibraryLoadingKnown()
  const settled = loading !== null && !loading.church && !loading.songs
  const queryKey = localIdQueryKey(kind, param)
  const lookup = useQuery({
    queryKey,
    queryFn: () => findLocalId(kind, param),
    enabled: byUuid,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    refetchInterval: (query) =>
      typeof query.state.data !== 'number' && looksOf(query.state) < MAX_LOOKS
        ? LOOK_AGAIN_MS
        : false,
  })

  if (!byUuid) {
    const id = Number(param)
    return Number.isInteger(id) && id > 0
      ? { state: 'found', id }
      : { state: 'missing' }
  }
  if (typeof lookup.data === 'number')
    return { state: 'found', id: lookup.data }
  const gaveUp =
    settled &&
    looksOf(queryClient.getQueryState(queryKey)) >= LOOKS_AFTER_LIBRARY
  return gaveUp ? { state: 'missing' } : { state: 'looking' }
}
