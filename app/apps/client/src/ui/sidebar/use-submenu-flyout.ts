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
 * or as soon as the focus leaves both, or on Escape. A row that moves under a
 * pointer at rest (another list folded) isn't hovered until the pointer moves.
 */
export function useSubmenuFlyout({
  hoverDelayMs,
  enabled,
}: SubmenuFlyoutOptions) {
  const rowRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [asked, setAsked] = useState<'hover' | 'keys' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lastMove = useRef<{ x: number; y: number }>(undefined)
  /** The pointer is on the row without having asked: its next move does. */
  const asksOnMove = useRef(false)
  const shown = enabled ? asked : null

  const after = (ms: number, then: () => void) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(then, ms)
  }
  const close = () => {
    asksOnMove.current = false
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
  useEffect(() => {
    if (!enabled) asksOnMove.current = true
  }, [enabled])
  useEffect(() => {
    const onMove = ({ clientX, clientY }: globalThis.PointerEvent) => {
      lastMove.current = { x: clientX, y: clientY }
    }
    document.addEventListener('pointermove', onMove)
    return () => document.removeEventListener('pointermove', onMove)
  }, [])

  // Wherever the focus is; the key goes on to the page's own Escape too.
  const isShown = shown !== null
  useEffect(() => {
    if (!isShown) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isShown])

  const isStill = (event: PointerEvent) =>
    event.clientX === lastMove.current?.x &&
    event.clientY === lastMove.current.y
  const askByHover = () => {
    asksOnMove.current = false
    clearTimeout(timer.current)
    if (asked) return
    if (hoverDelayMs === 0) setAsked('hover')
    else after(hoverDelayMs, () => setAsked('hover'))
  }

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
        if (isStill(event)) asksOnMove.current = true
        else askByHover()
      },
      onPointerMove: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' || !enabled) return
        if (asksOnMove.current && !isStill(event)) askByHover()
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
