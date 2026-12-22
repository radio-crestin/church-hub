import {
  type FocusEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

/** How long the pointer may be off the row and the list before the list goes. */
const LEAVE_MS = 300

interface SubmenuFlyoutOptions {
  /** How long the pointer rests on the row before the list shows. */
  hoverDelayMs: number
  /** False while the submenu is already open under its row: hovering shows nothing. */
  enabled: boolean
}

/**
 * A sidebar row's submenu shown beside it while a mouse hovers the row or the
 * list, or `showFromKeys` was called. It closes once the pointer has left both
 * (a pointer still on its way to the list, even over other rows, keeps it),
 * or as soon as the focus leaves both.
 */
export function useSubmenuFlyout({
  hoverDelayMs,
  enabled,
}: SubmenuFlyoutOptions) {
  const rowRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [asked, setAsked] = useState<'hover' | 'keys' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const shown = enabled ? asked : null

  const after = (ms: number, then: () => void) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(then, ms)
  }
  const close = () => {
    clearTimeout(timer.current)
    setAsked(null)
  }
  const inside = (node: EventTarget | null) =>
    node instanceof Node &&
    (rowRef.current?.contains(node) || panelRef.current?.contains(node))

  // Between the row and the list, each step nearer the list gives it more time.
  useEffect(() => {
    if (shown !== 'hover') return
    let nearest = Number.NEGATIVE_INFINITY
    const onMove = (event: globalThis.PointerEvent) => {
      if (inside(event.target)) {
        nearest = Number.NEGATIVE_INFINITY
        return
      }
      const left = panelRef.current?.getBoundingClientRect().left ?? 0
      if (event.clientX <= nearest || event.clientX > left) return
      nearest = event.clientX
      after(LEAVE_MS, close)
    }
    document.addEventListener('pointermove', onMove)
    return () => document.removeEventListener('pointermove', onMove)
  }, [shown])
  useEffect(() => () => clearTimeout(timer.current), [])

  return {
    rowRef,
    panelRef,
    shown,
    close,
    showFromKeys: () => {
      clearTimeout(timer.current)
      setAsked('keys')
    },
    /** For the element around the row; the list's events reach it too. */
    handlers: {
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' || !enabled) return
        clearTimeout(timer.current)
        if (asked) return
        if (hoverDelayMs === 0) setAsked('hover')
        else after(hoverDelayMs, () => setAsked('hover'))
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' || inside(event.relatedTarget)) return
        if (shown) after(LEAVE_MS, close)
        else close()
      },
      onBlur: (event: FocusEvent) => {
        if (!inside(event.relatedTarget)) close()
      },
    },
  }
}
