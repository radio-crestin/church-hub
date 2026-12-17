import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import { useWheelWhileFocused } from './useWheelWhileFocused'
import { stepValue, type ValueScale } from '../../utils/valueScale'

export interface ValueGestureOptions {
  value: number
  scale: ValueScale
  /** What a double-click resets it to. */
  defaultValue: number
  disabled?: boolean
  /** Pixels of drag for the whole travel; a fader's own height when omitted. */
  travelPx?: number
  /** Each move (`end` false) and the gesture's last value (`end` true): one change in the log. */
  onChange: (value: number, end: boolean) => void
}

const WHEEL_END_MS = 400
/** Shift drags ten times finer. */
const FINE_DRAG = 10

/**
 * One value-control behaviour for faders, knobs and numbers (docs/design/mixing.md
 * "Value controls"): drag from where it is touched (never a jump) in clear
 * steps (the scale's `snap`), Shift for fine unsnapped moves, double-click to reset, arrow keys (Shift fine, Page Up/Down
 * coarse, Home/End to the ends), the wheel only while focused. Each drag, key
 * hold or wheel burst ends once: one change, not hundreds.
 */
export function useValueGesture({
  value,
  scale,
  defaultValue,
  disabled,
  travelPx,
  onChange,
}: ValueGestureOptions) {
  const ref = useRef<HTMLDivElement | null>(null)
  const drag = useRef<{
    y: number
    position: number
    fine: boolean
    moved: boolean
  } | null>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const shown = dragged ?? value
  // Keys and wheel repeat faster than the parent re-renders: steps start from the last value sent.
  const latest = useRef(shown)
  latest.current = shown
  const wheelEnd = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The shown value already follows each step, so a key hold ends on "moved since key-down", not on a difference.
  const keyMoved = useRef(false)

  const move = useCallback(
    (next: number, end = false) => {
      const clamped = Math.min(scale.max, Math.max(scale.min, next))
      if (clamped !== latest.current || end) onChange(clamped, end)
      latest.current = clamped
      return clamped
    },
    [onChange, scale],
  )

  useEffect(
    () => () => {
      if (wheelEnd.current) clearTimeout(wheelEnd.current)
    },
    [],
  )

  const onWheelStep = useCallback(
    (direction: number, fine: boolean) => {
      move(stepValue(scale, latest.current, direction, fine))
      if (wheelEnd.current) clearTimeout(wheelEnd.current)
      wheelEnd.current = setTimeout(
        () => move(latest.current, true),
        WHEEL_END_MS,
      )
    },
    [move, scale],
  )
  useWheelWhileFocused(ref, onWheelStep, disabled)

  const startAt = (event: PointerEvent<HTMLElement>, moved = false) => ({
    y: event.clientY,
    position: scale.toPosition(latest.current),
    fine: event.shiftKey,
    moved,
  })

  const endDrag = () => {
    if (drag.current?.moved) move(latest.current, true)
    drag.current = null
    setDragged(null)
    setPointer(null)
  }

  const handlers = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (disabled || event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = startAt(event)
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      const start = drag.current
      if (!start) return
      // Shift pressed or released mid-drag re-anchors, so the value never jumps.
      if (event.shiftKey !== start.fine)
        drag.current = startAt(event, start.moved)
      const anchor = drag.current ?? start
      anchor.moved = true
      const travel = travelPx ?? (event.currentTarget.clientHeight || 1)
      const moved =
        (anchor.y - event.clientY) / travel / (event.shiftKey ? FINE_DRAG : 1)
      setPointer({ x: event.clientX, y: event.clientY })
      const value = scale.fromPosition(anchor.position + moved)
      setDragged(move(event.shiftKey ? value : scale.snap(value)))
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onDoubleClick: () => {
      if (!disabled) move(defaultValue, true)
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return
      const direction = {
        ArrowUp: 1,
        ArrowRight: 1,
        ArrowDown: -1,
        ArrowLeft: -1,
      }[event.key]
      const coarse = { PageUp: 1, PageDown: -1 }[event.key]
      let next: number | null = null
      if (direction) {
        next = stepValue(scale, latest.current, direction, event.shiftKey)
      } else if (coarse) {
        next = scale.snap(
          scale.fromPosition(scale.toPosition(latest.current) + coarse / 10),
        )
      } else if (event.key === 'Home') next = scale.min
      else if (event.key === 'End') next = scale.max
      if (next === null) return
      event.preventDefault()
      event.stopPropagation()
      const from = latest.current
      if (move(next) !== from) keyMoved.current = true
    },
    /** A key held down is one change: it ends when the key is let go. */
    onKeyUp: (event: KeyboardEvent<HTMLDivElement>) => {
      if (disabled || !keyMoved.current) return
      if (
        /^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End)$/.test(event.key)
      ) {
        keyMoved.current = false
        move(latest.current, true)
      }
    },
  }

  return {
    ref,
    shown,
    dragging: dragged !== null,
    pointer,
    handlers,
    commit: move,
  }
}
