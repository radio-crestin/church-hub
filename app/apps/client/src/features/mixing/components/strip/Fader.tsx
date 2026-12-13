import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'

import { MAX_DB, MIN_DB } from '../../constants'
import { dbToPosition, positionToDb } from '../../utils/faderPosition'
import { formatDb } from '../../utils/formatDb'
import { keyStepDb } from '../../utils/keyStepDb'

interface FaderProps {
  level: number
  /** What the fader sets, for screen readers ("Lead Vox fader"). */
  label: string
  disabled?: boolean
  onChange: (db: number) => void
  testId?: string
}

const UNITY_POSITION = dbToPosition(0)

/**
 * A console fader: drag it up or down from wherever it is touched (a tap
 * alone never moves it), arrow keys for 1 dB (Shift for 0.1), Page Up/Down
 * for 6 dB, Home for -∞, double-click for 0 dB. A sideways swipe scrolls the
 * strips. It follows the console except while it is being dragged.
 */
export function Fader({
  level,
  label,
  disabled,
  onChange,
  testId,
}: FaderProps) {
  const drag = useRef<{ startY: number; startPosition: number } | null>(null)
  const [draggedLevel, setDraggedLevel] = useState<number | null>(null)
  const shown = draggedLevel ?? level
  const position = dbToPosition(shown)
  // Keys repeat faster than the strip re-renders: each step starts from the last one sent.
  const latest = useRef(shown)
  latest.current = shown

  const change = (db: number) => {
    const next = Math.min(MAX_DB, Math.max(MIN_DB, Math.round(db * 10) / 10))
    if (next !== latest.current) onChange(next)
    latest.current = next
    return next
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startY: event.clientY, startPosition: position }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start) return
    const travel = event.currentTarget.clientHeight || 1
    const moved = (start.startY - event.clientY) / travel
    setDraggedLevel(change(positionToDb(start.startPosition + moved)))
  }

  const endDrag = () => {
    drag.current = null
    setDraggedLevel(null)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    const step = keyStepDb(event.key, event.shiftKey)
    if (step === null) return
    event.preventDefault()
    change(
      step === 'bottom'
        ? MIN_DB
        : step === 'top'
          ? MAX_DB
          : latest.current + step,
    )
  }

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={MIN_DB}
      aria-valuemax={MAX_DB}
      aria-valuenow={shown}
      aria-valuetext={`${formatDb(shown)} dB`}
      aria-disabled={disabled || undefined}
      data-testid={testId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
      onDoubleClick={() => !disabled && change(0)}
      className={`group relative h-full min-h-28 w-11 touch-pan-x rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-focus ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-ns-resize'
      }`}
    >
      <span className="absolute inset-y-3 left-1/2 w-1 -translate-x-1/2 rounded-full bg-field shadow-[inset_0_0_0_1px_var(--color-line-strong)]" />
      <span
        aria-hidden="true"
        className="absolute left-2 right-2 h-px bg-fg-hint"
        style={{ bottom: `calc(12px + ${UNITY_POSITION} * (100% - 24px))` }}
      />
      <span
        className="absolute left-1 right-1 h-6 rounded-md bg-raised shadow-[inset_0_0_0_1px_var(--color-line-strong)] group-hover:bg-hover group-focus-visible:shadow-[inset_0_0_0_1px_var(--color-focus)]"
        style={{ bottom: `calc(${position} * (100% - 24px))` }}
      >
        <span className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-fg-label" />
      </span>
    </div>
  )
}
