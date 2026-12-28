import { useReducer, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { TimedNoteDots } from './TimedNoteDots'
import type { NoteDots } from '../hooks/useNoteDots'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'
import { rulerStep } from '../utils/rulerStep'
import { timeAtX } from '../utils/timeAtX'

interface TimeRulerProps {
  durationMs: number
  width: number
  /** The part of it to draw, in px: a zoomed one has thousands of times. */
  drawn: { from: number; width: number }
  notes: RecordingNote[]
  dots: NoteDots
  /** Where the playhead is now, for the arrow keys and screen readers. */
  positionAt: (now: number) => number
  /** While dragging: where the pointer is (null once it lets go). */
  onScrub: (ms: number | null) => void
  onSeek: (ms: number) => void
  canEdit: boolean
}

/** An arrow key moves the playhead this far; with Shift, ten times as far. */
const KEY_STEP_MS = 5000

/**
 * The scrub area: times along the top, the notes as dots along the bottom
 * edge. Click or drag to move the playhead (sent when the pointer lets go);
 * with focus, ← → move it by 5 s (Shift: 50 s), Home and End to the ends.
 */
export function TimeRuler({
  durationMs,
  width,
  drawn,
  notes,
  dots,
  positionAt,
  onScrub,
  onSeek,
  canEdit,
}: TimeRulerProps) {
  const { t } = useTranslation('mixing')
  const ref = useRef<HTMLDivElement>(null)
  const info = canEdit
    ? `${t('recordings.info.ruler')}; ${t('recordings.info.noteMenu')}`
    : t('recordings.info.ruler')
  // A seek only moves the playhead's ref; re-render so the slider's value follows a key.
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const step = rulerStep(durationMs, width)
  const ticks: number[] = []
  const msPerPx = durationMs / Math.max(1, width)
  const first = Math.floor((drawn.from * msPerPx) / step) * step
  const last = Math.min(durationMs, (drawn.from + drawn.width) * msPerPx)
  for (let at = first; at < last; at += step) ticks.push(at)
  const at = (event: React.PointerEvent) =>
    timeAtX(event.clientX, ref.current!, durationMs)
  const position = Math.round(positionAt(performance.now()))

  const onKeyDown = (event: React.KeyboardEvent) => {
    const jump = event.shiftKey ? KEY_STEP_MS * 10 : KEY_STEP_MS
    const now = positionAt(performance.now())
    const target = {
      ArrowLeft: now - jump,
      ArrowRight: now + jump,
      Home: 0,
      End: durationMs,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    event.stopPropagation()
    onSeek(Math.min(durationMs, Math.max(0, Math.round(target))))
    refresh()
  }

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={t('recordings.player.ruler')}
      aria-valuemin={0}
      aria-valuemax={durationMs}
      aria-valuenow={position}
      aria-valuetext={formatDuration(position)}
      data-testid="mixing-recordings-ruler"
      data-tooltip={info}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        // A right-click (Ctrl and a click on a Mac) opens the menu: the playhead stays.
        if (event.button !== 0 || event.ctrlKey) return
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
      onPointerCancel={() => onScrub(null)}
      className="relative min-h-0 flex-1 cursor-text touch-none select-none overflow-hidden outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
    >
      {ticks.map((tick) => (
        <span
          key={tick}
          className="absolute inset-y-0 flex flex-col justify-between"
          style={{ left: `${(tick / durationMs) * 100}%` }}
        >
          <span className="mt-1 ml-1 text-xs leading-none text-fg-hint tabular-nums">
            {formatDuration(tick)}
          </span>
          <span className="h-2 w-px bg-line-strong" />
        </span>
      ))}
      <TimedNoteDots
        notes={notes}
        durationMs={durationMs}
        width={width}
        dots={dots}
        className="bottom-1 max-md:after:-inset-x-2 max-md:after:-top-[30px] max-md:after:-bottom-1"
      />
    </div>
  )
}
