import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { LaneNoteMarker } from './LaneNoteMarker'
import { useInfo } from '../../hooks/useInfoLine'
import { meterColors } from '../../meters/utils/meterColors'
import { useStaticCanvas } from '../hooks/useStaticCanvas'
import type { RecordingNote } from '../types'
import { timeAtX } from '../utils/timeAtX'
import { waveformHeight } from '../utils/waveformHeight'

interface LaneWaveformProps {
  /** The track's name: a label on the lane on a phone, where the header has no room for it. */
  name: string
  /** Peaks 0..1 in equal slices; undefined while they load or before it is finished. */
  peaks: number[] | undefined
  dimmed: boolean
  notes: RecordingNote[]
  durationMs: number
  onSeek: (ms: number) => void
}

/**
 * A lane's waveform, in a quiet grey on `bg-field`, on a dB scale; a lane
 * not heard (muted, another soloed) fades. A click moves the playhead there.
 */
export function LaneWaveform({
  name,
  peaks,
  dimmed,
  notes,
  durationMs,
  onSeek,
}: LaneWaveformProps) {
  const { t } = useTranslation('mixing')
  const lane = useRef<HTMLDivElement>(null)
  const info = useInfo(t('recordings.info.lane', { name }))
  const ref = useStaticCanvas(
    (ctx, width, height) => {
      if (!peaks?.length) return
      const colors = meterColors()
      ctx.fillStyle = colors.hint
      ctx.globalAlpha = dimmed ? 0.3 : 1
      const middle = height / 2
      for (let x = 0; x < width; x++) {
        const from = Math.floor((x / width) * peaks.length)
        const to = Math.max(
          from + 1,
          Math.floor(((x + 1) / width) * peaks.length),
        )
        let peak = 0
        for (let i = from; i < to; i++) peak = Math.max(peak, peaks[i] ?? 0)
        const h = Math.max(1, waveformHeight(peak) * (height - 6))
        ctx.fillRect(x, middle - h / 2, 1, h)
      }
      ctx.globalAlpha = 1
    },
    [peaks, dimmed],
  )
  return (
    <div
      ref={lane}
      {...info}
      onClick={(event) =>
        onSeek(timeAtX(event.clientX, lane.current!, durationMs))
      }
      className="relative h-12 cursor-text border-b border-line bg-field max-md:h-14"
    >
      <canvas ref={ref} aria-hidden="true" className="block h-full w-full" />
      <span
        className={`pointer-events-none absolute top-1 left-1 max-w-[70%] truncate rounded-sm bg-field/85 px-1 text-xs md:hidden ${dimmed ? 'text-fg-hint' : 'text-fg-label'}`}
      >
        {name}
      </span>
      {notes.map((note) => (
        <LaneNoteMarker
          key={note.id}
          note={note}
          durationMs={durationMs}
          onSeek={onSeek}
        />
      ))}
    </div>
  )
}
