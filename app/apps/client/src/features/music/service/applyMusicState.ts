import type { QueryClient } from '@tanstack/react-query'

import { playerStateQuery } from '../hooks/playerStateQuery'
import type { ServerPlayerState } from '../types'

/**
 * Takes in the player's state as the server sends it. A track that starts was
 * counted as played: the lists' play counts and "last played" are read again.
 */
export function applyMusicState(
  queryClient: QueryClient,
  state: ServerPlayerState,
): void {
  const before = queryClient.getQueryData(playerStateQuery.queryKey)
  queryClient.setQueryData(playerStateQuery.queryKey, state)

  const trackId = state.currentTrack?.id
  if (trackId === undefined || trackId === before?.currentTrack?.id) return
  void queryClient.invalidateQueries({ queryKey: ['music', 'files'] })
  void queryClient.invalidateQueries({ queryKey: ['music', 'playlist'] })
}
