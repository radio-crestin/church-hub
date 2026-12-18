import { LaneNoteMarker } from './LaneNoteMarker'
import { meterColors } from '../../meters/utils/meterColors'
import { useStaticCanvas } from '../hooks/useStaticCanvas'
import type { RecordingNote } from '../types'

interface LaneWaveformProps {
  /** Peaks 0..1 in equal slices; undefined while they load or before it is finished. */
  peaks: number[] | undefined
  dimmed: boolean
  notes: RecordingNote[]
  durationMs: number
  onSeek: (ms: number) => void
}

/** A lane's waveform, in a quiet grey on `bg-field`; a lane not heard (muted, another soloed) fades. */
export function LaneWaveform({
  peaks,
  dimmed,
  notes,
  durationMs,
  onSeek,
}: LaneWaveformProps) {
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
        const h = Math.max(1, peak * (height - 6))
        ctx.fillRect(x, middle - h / 2, 1, h)
      }
      ctx.globalAlpha = 1
    },
    [peaks, dimmed],
  )
  return (
    <div className="relative h-12 border-b border-line bg-field max-md:h-14">
      <canvas ref={ref} aria-hidden="true" className="block h-full w-full" />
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
