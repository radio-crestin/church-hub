import {
  type FocusEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

/** A pointer crossing the row on its way elsewhere is gone by then. */
const HOVER_DELAY_MS = 150
/** How long the pointer may be off the sidebar's list before the submenu folds. */
const LEAVE_MS = 300

/**
 * Whether a mouse resting on a sidebar row holds its submenu open, under it
 * (or `showFromKeys` was called). The rows slide as it folds, so it stays
 * open while the pointer is anywhere on the sidebar's list, where the next
 * click may go; it folds once the pointer or the focus has left, on Escape,
 * and on going to another page (`elsewhere`: its path, null on the row's own
 * page). A row that slides under a pointer at rest (another list folded)
 * isn't hovered until the pointer moves. `enabled` is false while the submenu
 * is open anyway.
 */
export function useSubmenuHover(enabled: boolean, elsewhere: string | null) {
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
  const foldSoon = () =>
    after(LEAVE_MS, () => {
      // The keyboard is in the submenu: it folds when the focus leaves it.
      if (!focusedRow(':focus-visible')) close()
    })
  const list = () => areaRef.current?.closest('nav')
  const focusedRow = (selector: ':focus' | ':focus-visible') =>
    areaRef.current?.querySelector(`[data-submenu-row]${selector}`)

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (enabled) return
    close()
    asksOnMove.current = true
  }, [enabled])
  useEffect(() => {
    if (elsewhere === null) return
    clearTimeout(timer.current)
    setAsked(null)
  }, [elsewhere])
  useEffect(() => {
    const onMove = ({ clientX, clientY }: globalThis.PointerEvent) => {
      lastMove.current = { x: clientX, y: clientY }
    }
    document.addEventListener('pointermove', onMove)
    return () => document.removeEventListener('pointermove', onMove)
  }, [])

  const isShown = shown !== null
  useEffect(() => {
    const listElement = list()
    if (!isShown || !listElement) return
    const onEnter = () => clearTimeout(timer.current)
    const onLeave = (event: globalThis.PointerEvent) => {
      if (event.pointerType === 'mouse') foldSoon()
    }
    listElement.addEventListener('pointerenter', onEnter)
    listElement.addEventListener('pointerleave', onLeave)
    return () => {
      listElement.removeEventListener('pointerenter', onEnter)
      listElement.removeEventListener('pointerleave', onLeave)
    }
  }, [isShown])

  // Wherever the focus is; the key goes on to the page's own Escape too.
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
      },
      onBlur: (event: FocusEvent) => {
        if (!shown || areaRef.current?.contains(event.relatedTarget)) return
        // A press on another page's row takes the focus: folding now would
        // slide that row away before the press ends.
        if (shown === 'keys' || !list()?.matches(':hover')) foldSoon()
      },
    },
  }
}
