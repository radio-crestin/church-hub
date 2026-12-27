import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { LaneNoteMarker } from './LaneNoteMarker'
import { LaneSoundText } from './LaneSoundText'
import { meterColors } from '../../meters/utils/meterColors'
import type { NoteMenuTrigger } from '../hooks/useNoteMenu'
import { useStaticCanvas } from '../hooks/useStaticCanvas'
import { useTimelineInfo } from '../hooks/useTimelineInfo'
import type { RecordingNote } from '../types'
import { peakAtColumn } from '../utils/peakAtColumn'
import { timeAtX } from '../utils/timeAtX'
import { waveformHeight } from '../utils/waveformHeight'

interface LaneWaveformProps {
  /** The track's number. */
  index: number
  /** The track's name: a label on the lane on a phone, where the header has no room for it. */
  name: string
  /** Peaks 0..1 in equal slices; none when its file can't be read, undefined while they load or before it is finished. */
  peaks: number[] | undefined
  /** The whole timeline's width, and the part of it to draw, in px. */
  width: number
  drawn: { from: number; width: number }
  dimmed: boolean
  notes: RecordingNote[]
  durationMs: number
  onSeek: (ms: number) => void
  /** What opens the menu that adds a note here. */
  noteMenu: NoteMenuTrigger
  canEdit: boolean
}

/**
 * A lane's waveform, in a quiet grey on `bg-field`, on a dB scale; a lane
 * not heard (muted, another soloed) fades. A click moves the playhead there.
 */
export function LaneWaveform({
  index,
  name,
  peaks,
  width,
  drawn,
  dimmed,
  notes,
  durationMs,
  onSeek,
  noteMenu,
  canEdit,
}: LaneWaveformProps) {
  const { t } = useTranslation('mixing')
  const lane = useRef<HTMLDivElement>(null)
  const info = useTimelineInfo(t('recordings.info.lane', { name }), canEdit)
  const ref = useStaticCanvas(
    (ctx, drawnWidth, height) => {
      if (!peaks?.length) return
      const colors = meterColors()
      ctx.fillStyle = colors.hint
      ctx.globalAlpha = dimmed ? 0.3 : 1
      const middle = height / 2
      for (let x = 0; x < drawnWidth; x++) {
        const peak = peakAtColumn(peaks, drawn.from + x, width)
        const h = Math.max(1, waveformHeight(peak) * (height - 6))
        ctx.fillRect(x, middle - h / 2, 1, h)
      }
      ctx.globalAlpha = 1
    },
    [peaks, dimmed, width, drawn.from],
  )
  return (
    <div
      ref={lane}
      data-testid={`mixing-recordings-waveform-${index}`}
      {...info}
      {...noteMenu}
      onClick={(event) =>
        onSeek(timeAtX(event.clientX, lane.current!, durationMs))
      }
      className="relative h-12 cursor-text border-b border-line bg-field max-md:h-14"
    >
      <canvas
        ref={ref}
        aria-hidden="true"
        className="absolute inset-y-0 h-full"
        style={{ left: drawn.from, width: drawn.width }}
      />
      {/* What is said on the lane stays in view while the time scrolls under it, right of the headers. */}
      <div className="pointer-events-none sticky left-[8.5rem] h-full w-[calc(100cqw-8.5rem)] md:left-72 md:w-[calc(100cqw-18rem)]">
        {peaks && <LaneSoundText peaks={peaks} />}
        <span
          className={`absolute top-1 left-1 max-w-[70%] truncate rounded-sm bg-field/85 px-1 text-xs md:hidden ${dimmed ? 'text-fg-hint' : 'text-fg-label'}`}
        >
          {name}
        </span>
      </div>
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
