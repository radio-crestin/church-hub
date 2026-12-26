import { useRef } from 'react'

import { TrackClipLight } from './TrackClipLight'
import { useMeterCanvas } from '../../meters/hooks/useMeterCanvas'
import { follow, restingBallistics } from '../../meters/utils/ballistics'
import { drawMeterBar, meterBarLook } from '../../meters/utils/drawMeterBar'
import { readRecordingLive } from '../service/recordingLiveStore'
import type { RecordingTrack } from '../types'

/** Levels older than this are silence: the recording stopped sending them. */
const STALE_MS = 500

interface InputMeterProps {
  recordingId: string
  track: RecordingTrack
}

/**
 * One track's input meter in the live recording's bridge: a clip light on
 * top, a thin vertical bar drawn at the display's rate, its number and name.
 */
export function InputMeter({ recordingId, track }: InputMeterProps) {
  const bar = useRef(restingBallistics())
  const ref = useMeterCanvas(
    (ctx, width, height) => drawMeterBar(ctx, 0, width, height, bar.current),
    (pixels, now) => {
      const live = readRecordingLive()
      const fresh =
        live?.id === recordingId && !live.paused && now - live.at < STALE_MS
      follow(
        bar.current,
        fresh ? (live.levels[track.index - 1] ?? -90) : -90,
        now,
      )
      return meterBarLook(bar.current, pixels)
    },
  )
  return (
    <div
      data-testid={`mixing-recordings-meter-${track.index}`}
      className="flex w-9 shrink-0 flex-col items-center gap-1"
    >
      <div className="flex w-2 flex-col gap-1">
        <TrackClipLight track={track.index} name={track.name} />
        <canvas
          ref={ref}
          aria-hidden="true"
          className="block h-24 w-2 rounded-sm max-md:h-20"
        />
      </div>
      <span className="text-xs text-fg-hint tabular-nums">{track.index}</span>
      <span
        data-tooltip={track.name}
        className="block w-9 truncate text-center text-xs text-fg-label"
      >
        {track.name}
      </span>
    </div>
  )
}
