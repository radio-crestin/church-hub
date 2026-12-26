import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { hasPcTools } from '~/features/app-runtime'
import { NOTIFICATIONS_QUERY_KEY } from '~/features/notifications/service/notificationsApi'
import { usePermissions } from '~/provider/permissions-provider'
import {
  cancelSongUpdates,
  getSongUpdates,
  recountSourceSongs,
  resolveChangedSongs,
  runSongUpdates,
  type SongUpdatesState,
  setAutoUpdateSongs,
  setSourceSync,
  syncPendingSongs,
} from '../service/songUpdatesApi'
import { untilSynced } from '../service/untilSynced'

export const SONG_UPDATES_QUERY_KEY = ['song-updates'] as const

/** Often while a check runs, rarely otherwise (the server checks daily). */
const RUNNING_POLL_MS = 3000
const IDLE_POLL_MS = 5 * 60_000

/**
 * The server's song updates: each source's waiting songs and what the sync
 * did. The heavy work is the server's, in a process of its own; this only reads
 * the result and asks for a check, a cancel or a sync.
 */
export function useSongUpdates() {
  const { hasPermission } = usePermissions()
  const queryClient = useQueryClient()
  const query = useQuery<SongUpdatesState>({
    queryKey: SONG_UPDATES_QUERY_KEY,
    queryFn: getSongUpdates,
    // The church PC checks the sources: without its app there are no updates.
    // Only who may run a check or a sync reads them (as the server says).
    enabled: hasPcTools() && hasPermission('songs.create'),
    refetchInterval: (q) =>
      q.state.data?.running ? RUNNING_POLL_MS : IDLE_POLL_MS,
  })
  // A check, a cancel or a sync adds to the notifications.
  const setState = (state: SongUpdatesState) => {
    queryClient.setQueryData(SONG_UPDATES_QUERY_KEY, state)
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY })
  }

  const run = useMutation({ mutationFn: runSongUpdates, onSuccess: setState })
  const cancel = useMutation({
    mutationFn: cancelSongUpdates,
    onSuccess: setState,
  })
  const showState = (state: SongUpdatesState) =>
    queryClient.setQueryData(SONG_UPDATES_QUERY_KEY, state)
  const sync = useMutation({
    mutationFn: () => untilSynced(syncPendingSongs(), showState),
    onSuccess: setState,
  })
  const autoUpdate = useMutation({
    mutationFn: setAutoUpdateSongs,
    onSuccess: setState,
  })
  const sourceSync = useMutation({
    mutationFn: (source: { id: string; enabled: boolean }) =>
      setSourceSync(source.id, source.enabled),
    onSuccess: setState,
  })
  const recount = useMutation({
    mutationFn: recountSourceSongs,
    onSuccess: setState,
  })

  const resolve = useMutation({
    mutationFn: (choice: {
      sourceId: string
      songIds: number[]
      action: 'update' | 'keep'
    }) =>
      untilSynced(
        resolveChangedSongs(choice.sourceId, choice.songIds, choice.action),
        showState,
      ),
    onSuccess: (state, choice) => {
      setState(state)
      if (choice.action === 'update') {
        void queryClient.invalidateQueries({ queryKey: ['songs'] })
      }
    },
  })

  const off = new Set(query.data?.offSourceIds)
  const sources = (query.data?.sources ?? []).filter(
    (source) => !off.has(source.sourceId),
  )
  return {
    state: query.data,
    isRunning: query.data?.running ?? false,
    /** New songs waiting for the user's approval, and updates if they may edit songs. */
    pendingCount: sources.reduce(
      (sum, s) =>
        sum + s.newCount + (hasPermission('songs.edit') ? s.changedCount : 0),
      0,
    ),
    checkNow: (options: { force?: boolean; sourceIds?: string[] } = {}) =>
      run.mutateAsync(options),
    cancel: () => cancel.mutate(),
    syncPending: () => sync.mutateAsync(),
    isSyncing: sync.isPending,
    setAutoUpdate: autoUpdate.mutate,
    /** Whether a source syncs: every one does until turned off. */
    isSourceOn: (sourceId: string) => !off.has(sourceId),
    setSourceOn: (id: string, enabled: boolean) =>
      sourceSync.mutate({ id, enabled }),
    recount: (sourceId: string) => recount.mutate(sourceId),
    /** Updates or keeps some library songs a source changed. */
    resolveChanged: resolve.mutateAsync,
    isResolving: resolve.isPending,
  }
}
