import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  getLibraryShares,
  saveLibraryShare,
  stopLibraryShare,
  syncLibraryShare,
} from '../service/songSourcesSettingsApi'

const SHARES_KEY = ['song-sources', 'shares'] as const
/** How often the shares are read again while one is being published. */
const WHILE_SYNCING_MS = 1_000

/** The shares; read again every second while one publishes in the background. */
export function useLibraryShares(enabled = true) {
  return useQuery({
    queryKey: SHARES_KEY,
    queryFn: getLibraryShares,
    enabled,
    refetchInterval: (query) =>
      query.state.data?.shares.some((share) => share.syncing)
        ? WHILE_SYNCING_MS
        : false,
  })
}

/** A change to a share; the shares are read again after it, failed or not. */
function useShareMutation<T>(mutationFn: (arg: T) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: SHARES_KEY }),
  })
}

export const useSaveLibraryShare = () => useShareMutation(saveLibraryShare)
export const useSyncLibraryShare = () => useShareMutation(syncLibraryShare)
export const useStopLibraryShare = () => useShareMutation(stopLibraryShare)
