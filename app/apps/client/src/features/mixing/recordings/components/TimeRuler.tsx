import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { RulerNoteMarker } from './RulerNoteMarker'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'
import { rulerStep } from '../utils/rulerStep'
import { timeAtX } from '../utils/timeAtX'

interface TimeRulerProps {
  durationMs: number
  width: number
  notes: RecordingNote[]
  /** While dragging: where the pointer is (null once it lets go). */
  onScrub: (ms: number | null) => void
  onSeek: (ms: number) => void
}

/**
 * The scrub area: times along the recording, its notes as markers. Click or
 * drag to move the playhead; it is sent when the pointer lets go.
 */
export function TimeRuler({
  durationMs,
  width,
  notes,
  onScrub,
  onSeek,
}: TimeRulerProps) {
  const { t } = useTranslation('mixing')
  const ref = useRef<HTMLDivElement>(null)
  const step = rulerStep(durationMs, width)
  const ticks: number[] = []
  for (let at = 0; at < durationMs; at += step) ticks.push(at)
  const at = (event: React.PointerEvent) =>
    timeAtX(event.clientX, ref.current!, durationMs)

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={-1}
      aria-label={t('recordings.player.ruler')}
      aria-valuemin={0}
      aria-valuemax={durationMs}
      data-testid="mixing-recordings-ruler"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        onScrub(at(event))
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          onScrub(at(event))
        }
      }}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        onScrub(null)
        onSeek(at(event))
      }}
      className="relative h-7 cursor-text touch-none select-none overflow-hidden max-md:h-8"
    >
      {ticks.map((tick) => (
        <span
          key={tick}
          className="absolute bottom-0 flex h-full items-end"
          style={{ left: `${(tick / durationMs) * 100}%` }}
        >
          <span className="h-2 w-px bg-line-strong" />
          <span className="mb-0.5 ml-1 text-xs leading-none text-fg-hint tabular-nums">
            {formatDuration(tick)}
          </span>
        </span>
      ))}
      {notes.map(
        (note) =>
          note.atMs !== null && (
            <RulerNoteMarker
              key={note.id}
              note={note}
              left={(note.atMs / durationMs) * 100}
              onSeek={onSeek}
            />
          ),
      )}
    </div>
  )
}
