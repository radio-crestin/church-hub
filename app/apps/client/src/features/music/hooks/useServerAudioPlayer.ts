import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'

import { useWebSocket } from '~/features/presentation/hooks/useWebSocket'
import type { MusicSettings, QueueOrder, ServerPlayerState } from '../types'

const defaultState: ServerPlayerState = {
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
  updatedAt: 0,
}

export function useServerAudioPlayer() {
  const { send, status } = useWebSocket()
  const queryClient = useQueryClient()

  const { data: state } = useQuery<ServerPlayerState>({
    queryKey: ['music', 'playerState'],
    queryFn: () => defaultState,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  })

  // Track if we've already requested state to avoid duplicate requests
  const hasRequestedState = useRef(false)

  // Request state from server when connected and state hasn't been received yet
  useEffect(() => {
    if (
      status === 'connected' &&
      !hasRequestedState.current &&
      state?.updatedAt === 0
    ) {
      hasRequestedState.current = true
      send({ type: 'music_get_state' })
    }
  }, [status, state?.updatedAt, send])

  // A track that starts was counted as played: refresh the lists' play
  // counts and "last played".
  const playingItemId = state?.currentTrack?.id
  useEffect(() => {
    if (playingItemId === undefined) return
    queryClient.invalidateQueries({ queryKey: ['music', 'files'] })
    queryClient.invalidateQueries({ queryKey: ['music', 'playlist'] })
  }, [playingItemId, queryClient])

  const play = useCallback(() => {
    send({ type: 'music_play' })
  }, [send])

  const pause = useCallback(() => {
    send({ type: 'music_pause' })
  }, [send])

  const togglePlayPause = useCallback(() => {
    if (state?.isPlaying) {
      pause()
    } else {
      play()
    }
  }, [state?.isPlaying, play, pause])

  const stop = useCallback(() => {
    send({ type: 'music_stop' })
  }, [send])

  const seek = useCallback(
    (time: number) => {
      send({ type: 'music_seek', payload: { time } })
    },
    [send],
  )

  const setVolume = useCallback(
    (volume: number) => {
      const level = Math.round(volume * 100)
      send({ type: 'music_volume', payload: { level } })
    },
    [send],
  )

  const toggleMute = useCallback(() => {
    const newMuted = !state?.isMuted
    send({ type: 'music_mute', payload: { muted: newMuted } })
  }, [send, state?.isMuted])

  const next = useCallback(() => {
    send({ type: 'music_next' })
  }, [send])

  const previous = useCallback(() => {
    send({ type: 'music_previous' })
  }, [send])

  const playAtIndex = useCallback(
    (index: number) => {
      send({ type: 'music_play_index', payload: { index } })
    },
    [send],
  )

  const playFile = useCallback(
    (fileId: number) => {
      send({ type: 'music_play_file', payload: { fileId } })
    },
    [send],
  )

  const addToQueue = useCallback(
    (fileIds: number | number[]) => {
      const ids = Array.isArray(fileIds) ? fileIds : [fileIds]
      send({ type: 'music_add_to_queue', payload: { fileIds: ids } })
    },
    [send],
  )

  const removeFromQueue = useCallback(
    (itemId: number) => {
      send({ type: 'music_remove_from_queue', payload: { itemId } })
    },
    [send],
  )

  const clearQueue = useCallback(() => {
    send({ type: 'music_clear_queue' })
  }, [send])

  const setQueueOrder = useCallback(
    (order: QueueOrder) => {
      send({ type: 'music_queue_order', payload: { order } })
    },
    [send],
  )

  const toggleLoop = useCallback(() => {
    send({ type: 'music_loop', payload: { loop: !state?.loop } })
  }, [send, state?.loop])

  const setRepeatVerses = useCallback(
    (repeat: boolean) => {
      send({ type: 'music_repeat_verses', payload: { repeat } })
    },
    [send],
  )

  const setStartAtZeroVolume = useCallback(
    (enabled: boolean) => {
      send({ type: 'music_start_at_zero_volume', payload: { enabled } })
    },
    [send],
  )

  const setSettings = useCallback(
    (settings: Partial<MusicSettings>) => {
      send({ type: 'music_settings', payload: settings })
    },
    [send],
  )

  const currentTrack = state?.currentTrack
    ? {
        queueId: String(state.currentTrack.id),
        fileId: state.currentTrack.fileId,
        path: state.currentTrack.path,
        filename: state.currentTrack.filename,
        title: state.currentTrack.title,
        artist: state.currentTrack.artist,
        album: state.currentTrack.album,
        duration: state.currentTrack.duration,
        format: state.currentTrack.format,
        song: state.currentTrack.song,
      }
    : null

  const shownState = state ?? defaultState

  return {
    state: shownState,
    currentTrack,
    canPlayPrevious: shownState.currentIndex > 0,
    canPlayNext:
      shownState.currentIndex < shownState.queueLength - 1 ||
      (shownState.loop && shownState.queueLength > 0),
    isConnected: status === 'connected',
    play,
    pause,
    togglePlayPause,
    stop,
    seek,
    setVolume,
    toggleMute,
    next,
    previous,
    playAtIndex,
    playFile,
    addToQueue,
    removeFromQueue,
    clearQueue,
    setQueueOrder,
    toggleLoop,
    setRepeatVerses,
    setStartAtZeroVolume,
    setSettings,
  }
}

export type ServerAudioPlayer = ReturnType<typeof useServerAudioPlayer>
