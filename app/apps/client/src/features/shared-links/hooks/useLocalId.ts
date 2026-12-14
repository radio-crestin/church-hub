import {
  type QueryState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useRef } from 'react'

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

export const localIdQueryKey = (kind: LinkedKind, uuid: string) =>
  ['local-id', kind, uuid] as const

/** How many answers the lookup has had: found, not found, or failed. */
const looksOf = (state: QueryState | undefined) =>
  (state?.dataUpdateCount ?? 0) + (state?.errorUpdateCount ?? 0)

/**
 * The item an address names, in this database: its own id as is
 * (`/songs/12`), or the church's uuid looked up (`/songs/<uuid>`), looked
 * for again while the library still arrives (a phone's first sync can take
 * minutes) and for a few seconds after.
 */
export function useLocalId(kind: LinkedKind, param: string): LocalId {
  const byUuid = isSyncUuid(param)
  const queryClient = useQueryClient()
  const loading = useLibraryLoadingKnown()
  const settled = loading !== null && !loading.church && !loading.songs
  const queryKey = localIdQueryKey(kind, param)
  const looksAfterLibrary = useLooksSince(
    settled,
    looksOf(queryClient.getQueryState(queryKey)),
  )
  const gaveUp = looksAfterLibrary >= LOOKS_AFTER_LIBRARY
  const lookup = useQuery({
    queryKey,
    queryFn: () => findLocalId(kind, param),
    enabled: byUuid && !gaveUp,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    refetchInterval: (query) =>
      typeof query.state.data !== 'number' ? LOOK_AGAIN_MS : false,
  })

  if (!byUuid) {
    const id = Number(param)
    return Number.isInteger(id) && id > 0
      ? { state: 'found', id }
      : { state: 'missing' }
  }
  if (typeof lookup.data === 'number')
    return { state: 'found', id: lookup.data }
  return gaveUp ? { state: 'missing' } : { state: 'looking' }
}

/** The looks made since `settled` turned true; 0 while it is false. */
function useLooksSince(settled: boolean, looks: number): number {
  const looksAtSettle = useRef<number | null>(null)
  if (!settled) looksAtSettle.current = null
  else looksAtSettle.current ??= looks
  return settled ? looks - (looksAtSettle.current ?? looks) : 0
}
