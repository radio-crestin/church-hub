import { useCallback, useEffect, useMemo, useRef } from 'react'

import type { MenuPoint } from './contextMenuTypes'

/** How long a finger rests on a row before its menu opens. */
const LONG_PRESS_MS = 500
/** A finger that travels further is scrolling, not pressing. */
const MOVE_TOLERANCE_PX = 10

/**
 * A touch held still on a row. iOS sends no `contextmenu` event for it, so the
 * press is timed here. One timer serves a whole list: a finger presses one row
 * at a time. `consume` reports a press that fired, once, so the caller can
 * swallow the click and the `contextmenu` event (Android sends one) that
 * follow it.
 */
export function useLongPress() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const start = useRef<MenuPoint | null>(null)
  const fired = useRef(false)

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    start.current = null
  }, [])

  useEffect(() => cancel, [cancel])

  const begin = useCallback(
    (event: React.PointerEvent, onLongPress: (point: MenuPoint) => void) => {
      cancel()
      fired.current = false
      if (event.pointerType !== 'touch') return
      const point = { x: event.clientX, y: event.clientY }
      start.current = point
      timer.current = setTimeout(() => {
        fired.current = true
        timer.current = null
        onLongPress(point)
      }, LONG_PRESS_MS)
    },
    [cancel],
  )

  const move = useCallback(
    (event: React.PointerEvent) => {
      const from = start.current
      if (!from) return
      const travelled =
        Math.abs(event.clientX - from.x) + Math.abs(event.clientY - from.y)
      if (travelled > MOVE_TOLERANCE_PX) cancel()
    },
    [cancel],
  )

  const hasFired = useCallback(() => fired.current, [])

  const consume = useCallback(() => {
    const wasFired = fired.current
    fired.current = false
    return wasFired
  }, [])

  return useMemo(
    () => ({ begin, move, cancel, hasFired, consume }),
    [begin, move, cancel, hasFired, consume],
  )
}
