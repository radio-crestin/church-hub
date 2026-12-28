import { useRef, useState } from 'react'

import type { LoopRegion } from '../types'
import { MIN_LOOP_MS } from '../utils/movedLoop'
import { timeAtX } from '../utils/timeAtX'

interface SectionDragOptions {
  durationMs: number
  section: LoopRegion | null
  /** The section let go of; `edge`: one of its ends was moved, not a new one chosen. */
  onSection: (section: LoopRegion, edge: boolean) => void
}

/** The pointer moves this far before it drags: less is a click. */
const DRAG_PX = 4

const span = (a: number, b: number): LoopRegion => ({
  startMs: Math.min(a, b),
  endMs: Math.max(a, b),
})

/**
 * Selecting a section of the timeline with a pointer: a drag chooses a new
 * one, and a drag that starts on an end of it (an element with `data-edge`)
 * moves that end, past the other one too. A press that doesn't move stays a
 * click of what is under it. The element the handlers are on is as wide as
 * the timeline.
 */
export function useSectionDrag({
  durationMs,
  section,
  onSection,
}: SectionDragOptions) {
  const [draft, setDraft] = useState<LoopRegion | null>(null)
  const press = useRef<{
    id: number
    x: number
    fromMs: number
    edge: boolean
  } | null>(null)
  const cancel = () => {
    press.current = null
    setDraft(null)
  }
  /** The click that follows a drag is not one. */
  const dragged = useRef(false)

  /** `touch: false`: a finger scrolls there, only a mouse or a pen selects. */
  const handlers = ({ touch }: { touch: boolean }) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      dragged.current = false
      // A second finger zooms: nothing is selected.
      if (!event.isPrimary) return cancel()
      if (event.button !== 0 || (!touch && event.pointerType === 'touch'))
        return
      const edge = (event.target as HTMLElement).dataset.edge
      const other = edge === 'start' ? section?.endMs : section?.startMs
      press.current = {
        id: event.pointerId,
        x: event.clientX,
        fromMs:
          edge && other !== undefined
            ? other
            : timeAtX(event.clientX, event.currentTarget, durationMs),
        edge: Boolean(edge),
      }
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      if (press.current?.id !== event.pointerId) return
      // Let go of outside, before it was a drag.
      if (event.buttons === 0) return cancel()
      if (!draft) {
        if (Math.abs(event.clientX - press.current.x) < DRAG_PX) return
        // Only now: captured from the start, a click would never reach the lane under it.
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      const at = timeAtX(event.clientX, event.currentTarget, durationMs)
      setDraft(span(press.current.fromMs, at))
    },
    onPointerUp: () => {
      const { edge } = press.current ?? { edge: false }
      press.current = null
      if (!draft) return
      dragged.current = true
      setDraft(null)
      const length = Math.max(MIN_LOOP_MS, draft.endMs - draft.startMs)
      const startMs = Math.max(0, Math.min(draft.startMs, durationMs - length))
      onSection({ startMs, endMs: startMs + length }, edge)
    },
    onPointerCancel: cancel,
    onClickCapture: (event: React.MouseEvent) => {
      if (!dragged.current) return
      dragged.current = false
      event.stopPropagation()
    },
  })

  return { draft, handlers }
}

export type SectionDrag = ReturnType<typeof useSectionDrag>
