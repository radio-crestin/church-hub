import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'
import type { LoopRegion } from '../types'
import { formatDuration } from '../utils/formatDuration'
import { movedLoop } from '../utils/movedLoop'

interface LoopEdgeProps {
  edge: 'start' | 'end'
  loop: LoopRegion
  durationMs: number
  onLoop: (region: LoopRegion | null) => void
  ref?: React.Ref<HTMLSpanElement>
}

/** An arrow key moves an edge this far; with Shift, ten times as far. */
const KEY_STEP_MS = 1000

/**
 * The section's start or end, a slider on the region's edge: dragged with a
 * pointer (the band moves the element with this `data-edge`), or ← → move it
 * by 1 s (Shift: 10 s), Home and End to the ends, Delete clears the section.
 * It takes hold mostly outside the region, so a short one's two ends never
 * cover each other.
 */
export function LoopEdge({
  edge,
  loop,
  durationMs,
  onLoop,
  ref,
}: LoopEdgeProps) {
  const { t } = useTranslation('mixing')
  const info = useInfo(t('recordings.info.loopEdge'))
  const value = edge === 'start' ? loop.startMs : loop.endMs
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onLoop(null)
      return
    }
    const step = event.shiftKey ? KEY_STEP_MS * 10 : KEY_STEP_MS
    const target = {
      ArrowLeft: value - step,
      ArrowDown: value - step,
      ArrowRight: value + step,
      ArrowUp: value + step,
      Home: 0,
      End: durationMs,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    event.stopPropagation()
    onLoop(movedLoop(loop, edge, target, durationMs))
  }
  return (
    <span
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={t(`recordings.player.loopEdge.${edge}`)}
      aria-valuemin={0}
      aria-valuemax={durationMs}
      aria-valuenow={value}
      aria-valuetext={formatDuration(value)}
      data-testid={`mixing-recordings-loop-${edge}`}
      {...info}
      data-edge={edge}
      onKeyDown={onKeyDown}
      className={`absolute inset-y-0 z-10 w-3 cursor-ew-resize outline-none after:pointer-events-none after:absolute after:inset-y-0 after:w-0.5 after:bg-fg focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:w-11 ${edge === 'start' ? '-ml-2 after:left-2 max-md:-ml-9 max-md:after:left-9' : '-ml-1 after:right-2 max-md:-ml-2 max-md:after:right-9'}`}
      style={{ left: `${(value / durationMs) * 100}%` }}
    />
  )
}
