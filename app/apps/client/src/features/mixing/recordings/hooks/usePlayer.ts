import { useCallback, useRef, useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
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
import { playingLanesOf } from '../utils/playingLanesOf'

/**
 * The player of one recording: its lanes' channel, mute and solo, where it
 * starts, the loop, and the transport. Playing goes through the console
 * (playback_start); a change while it plays is sent at once (playback_update).
 * Keyed by the recording: another one starts with its own lanes.
 */
export function usePlayer(recording: Recording, playing: PlaybackState | null) {
  const active =
    playing?.recordingId === recording.id &&
    (playing.status === 'playing' || playing.status === 'paused')
  const status = active ? playing.status : 'stopped'
  // Opened while it plays (from the side menu, say): it shows how it plays.
  const [lanes, setLanes] = useState(() => ({
    ...laneSettingsOf(recording.tracks),
    ...(active && playingLanesOf(playing.tracks)),
  }))
  const [loop, setLoopRegion] = useState<LoopRegion | null>(
    active ? playing.loop : null,
  )
  const [loopOn, setLoopOn] = useState(loop !== null)
  /** Where Play starts: the last place clicked on the ruler. */
  const startRef = useRef(active ? playing.positionMs : 0)
  /** While the ruler is dragged: where the pointer is, shown before it is sent. */
  const scrubRef = useRef<number | null>(null)
  const start = useRecordingAction<object>('playback_start')
  const update = useRecordingAction<object>('playback_update')
  const stopAction = useRecordingAction<object>('playback_stop')

  // Once, as it ends: not again over a place chosen since, when the page comes back.
  useEffectOnChange(() => {
    const live = readPlaybackLive()
    if (active || !live?.ended || live.recordingId !== recording.id) return
    startRef.current = 0
    wakeMeterLoop()
  }, [active, recording.id])

  const { startMs, endMs } = (active && playing.loop) || {}
  const positionAt = useCallback(
    (now: number) => {
      if (scrubRef.current !== null) return scrubRef.current
      const live = readPlaybackLive()
      if (!active || !live || live.recordingId !== recording.id) {
        return startRef.current
      }
      const at = live.positionMs + (live.paused ? 0 : now - live.at)
      // Between two frames it goes round the section by itself.
      if (startMs !== undefined && endMs !== undefined && endMs > startMs) {
        if (live.positionMs < endMs && at >= endMs) {
          return startMs + ((at - endMs) % (endMs - startMs))
        }
      }
      return Math.min(recording.durationMs, at)
    },
    [active, recording.id, recording.durationMs, startMs, endMs],
  )

  const play = () => {
    if (status === 'paused') return update.mutate({ paused: false })
    const from = startRef.current
    if (loopOn && loop && (from < loop.startMs || from >= loop.endMs)) {
      startRef.current = loop.startMs
    }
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

  /** A section chosen repeats at once; `on: false`: one whose repeat is off only changes. */
  const setLoop = (region: LoopRegion | null, on = Boolean(region)) => {
    setLoopRegion(region)
    setLoopOn(on)
    if (active && (on || loopOn)) update.mutate({ loop: on ? region : null })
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
    durationMs: recording.durationMs,
    loop,
    loopOn,
    setLoop,
    toggleLoop,
    busy: start.isPending || stopAction.isPending,
    error: start.error ?? update.error ?? stopAction.error,
  }
}

export type Player = ReturnType<typeof usePlayer>
