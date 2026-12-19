import { useCallback, useRef, useState } from 'react'

import { useRecordingAction } from './useRecordingAction'
import { wakeMeterLoop } from '../../meters/utils/meterLoop'
import { readPlaybackLive } from '../service/recordingLiveStore'
import type {
  LaneSettings,
  LoopRegion,
  PlaybackState,
  Recording,
} from '../types'
import { laneSettingsOf } from '../utils/laneSettingsOf'
import { playbackTracksArg } from '../utils/playbackTracksArg'

/**
 * The player of one recording: its lanes' channel, mute and solo, where it
 * starts, the loop, and the transport. Playing goes through the console
 * (playback_start); a change while it plays is sent at once (playback_update).
 * Keyed by the recording: another one starts with its own lanes.
 */
export function usePlayer(recording: Recording, playing: PlaybackState | null) {
  const [lanes, setLanes] = useState(() => laneSettingsOf(recording.tracks))
  const [loop, setLoopRegion] = useState<LoopRegion | null>(null)
  const [loopOn, setLoopOn] = useState(false)
  /** Where Play starts: the last place clicked on the ruler. */
  const startRef = useRef(0)
  /** While the ruler is dragged: where the pointer is, shown before it is sent. */
  const scrubRef = useRef<number | null>(null)
  const start = useRecordingAction<object>('playback_start')
  const update = useRecordingAction<object>('playback_update')
  const stopAction = useRecordingAction<object>('playback_stop')

  const active =
    playing?.recordingId === recording.id && playing.status !== 'stopped'
  const status = active ? playing.status : 'stopped'

  const positionAt = useCallback(
    (now: number) => {
      if (scrubRef.current !== null) return scrubRef.current
      const live = readPlaybackLive()
      if (!active || !live || live.recordingId !== recording.id) {
        return startRef.current
      }
      const moved = live.paused ? 0 : now - live.at
      return Math.min(recording.durationMs, live.positionMs + moved)
    },
    [active, recording.id, recording.durationMs],
  )

  const play = () => {
    if (status === 'paused') return update.mutate({ paused: false })
    start.mutate({
      recordingId: recording.id,
      tracks: playbackTracksArg(lanes),
      startMs: startRef.current,
      ...(loopOn && loop && { loop }),
    })
  }

  const pause = () => update.mutate({ paused: true })
  const stop = () => stopAction.mutate({})

  const seek = (ms: number) => {
    startRef.current = ms
    wakeMeterLoop()
    if (active) update.mutate({ seekMs: ms })
  }

  /** Shows the playhead under a dragged pointer; null when the drag ends. */
  const scrub = (ms: number | null) => {
    scrubRef.current = ms
    wakeMeterLoop()
  }

  const setLane = (index: number, change: Partial<LaneSettings>) => {
    const lane = { ...lanes[index]!, ...change }
    setLanes({ ...lanes, [index]: lane })
    if (active) update.mutate({ tracks: [{ index, ...lane }] })
  }

  const setLoop = (region: LoopRegion | null) => {
    setLoopRegion(region)
    setLoopOn(Boolean(region))
    if (active) update.mutate({ loop: region })
  }

  const toggleLoop = () => {
    const next = !loopOn && Boolean(loop)
    setLoopOn(next)
    if (active) update.mutate({ loop: next ? loop : null })
  }

  return {
    lanes,
    setLane,
    status,
    play,
    pause,
    stop,
    seek,
    scrub,
    positionAt,
    loop,
    loopOn,
    setLoop,
    toggleLoop,
    busy: start.isPending || stopAction.isPending,
    error: start.error ?? update.error ?? stopAction.error,
  }
}

export type Player = ReturnType<typeof usePlayer>
