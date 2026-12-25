import { queryOptions } from '@tanstack/react-query'

import type { ServerPlayerState } from '../types'

const NOTHING_LOADED: ServerPlayerState = {
  isPlaying: false,
  isPreparing: false,
  isStopping: false,
  currentTime: 0,
  duration: 0,
  volume: 0,
  isMuted: false,
  queueOrder: 'in_order',
  loop: false,
  repeatVerses: true,
  startAtZeroVolume: false,
  stopFadeSeconds: 0,
  zeroVolumeAfterStop: false,
  syncSystemVolume: false,
  canSyncSystemVolume: false,
  currentIndex: -1,
  queueLength: 0,
  currentTrack: null,
  queue: [],
  error: null,
  playCountedAt: 0,
  updatedAt: 0,
}

/** The player's state, which the server sends over the socket. */
export const playerStateQuery = queryOptions({
  queryKey: ['music', 'playerState'],
  queryFn: () => NOTHING_LOADED,
  staleTime: Number.POSITIVE_INFINITY,
  refetchOnWindowFocus: false,
  refetchOnMount: false,
})

/**
 * The state without what every tick of the playing time changes, so whoever
 * reads it is drawn again only when something else happened.
 */
export function withoutPlayingTime({
  currentTime: _currentTime,
  updatedAt,
  ...state
}: ServerPlayerState) {
  return { ...state, isReceived: updatedAt > 0 }
}

/** The player before the server said anything. */
export const EMPTY_PLAYER = withoutPlayingTime(NOTHING_LOADED)
