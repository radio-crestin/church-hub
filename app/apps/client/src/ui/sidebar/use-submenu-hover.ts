import {
  type FocusEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

/** A pointer crossing the row on its way elsewhere is gone by then. */
const HOVER_DELAY_MS = 150
/** How long the pointer may be off the row and its submenu before it folds. */
const LEAVE_MS = 300

/**
 * Whether a mouse resting on a sidebar row, or on its submenu under it, holds
 * the submenu open (or `showFromKeys` was called). It folds once the pointer
 * or the focus has left both, or on Escape. A row that slides under a pointer
 * at rest (another list folded) isn't hovered until the pointer moves.
 * `enabled` is false while the submenu is open anyway.
 */
export function useSubmenuHover(enabled: boolean) {
  /** Around the row and its submenu. */
  const areaRef = useRef<HTMLDivElement>(null)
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
  const focusedRow = (selector: ':focus' | ':focus-visible') =>
    areaRef.current?.querySelector(`[data-submenu-row]${selector}`)

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (enabled) return
    close()
    asksOnMove.current = true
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
      if (event.key !== 'Escape') return
      if (focusedRow(':focus')) areaRef.current?.querySelector('a')?.focus()
      close()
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
    if (!asked) after(HOVER_DELAY_MS, () => setAsked('hover'))
  }

  return {
    areaRef,
    shown,
    close,
    showFromKeys: () => {
      clearTimeout(timer.current)
      setAsked('keys')
    },
    handlers: {
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse') return
        if (!enabled || isStill(event)) asksOnMove.current = true
        else askByHover()
      },
      onPointerMove: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' || !enabled) return
        if (asksOnMove.current && !isStill(event)) askByHover()
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse') return
        if (!shown) close()
        // The keyboard is in the submenu: it folds when the focus leaves it.
        else if (!focusedRow(':focus-visible')) after(LEAVE_MS, close)
      },
      onBlur: (event: FocusEvent) => {
        if (!areaRef.current?.contains(event.relatedTarget)) close()
      },
    },
  }
}
