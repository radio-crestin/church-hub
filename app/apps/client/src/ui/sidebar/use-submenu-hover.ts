import {
  type FocusEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'

/** A pointer crossing the row on its way elsewhere is gone by then. */
const HOVER_DELAY_MS = 150
/** How long the pointer may be off the row and its submenu before it closes. */
const LEAVE_MS = 300

/**
 * What holds a sidebar row's submenu open for now: a mouse resting on the
 * row, or `show` (a press, the keyboard). It closes once the mouse or the
 * focus has left the row and the submenu, on a press elsewhere, on Escape,
 * and on going to another page (`elsewhere`: its path, null on the row's own
 * page). A row that comes under a pointer at rest isn't hovered until the
 * pointer moves. `enabled` is false while the submenu is open anyway.
 */
export function useSubmenuHover(
  /** Around the row and its submenu. */
  areaRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  elsewhere: string | null,
) {
  const [asked, setAsked] = useState<'hover' | 'press' | 'keys' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lastPointer = useRef<{ x: number; y: number; type: string }>(undefined)
  /** The pointer is on the row without having asked: its next move does. */
  const asksOnMove = useRef(false)
  const shown = enabled ? asked : null

  const after = (ms: number, then: () => void) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(then, ms)
  }
  const show = (by: 'press' | 'keys') => {
    clearTimeout(timer.current)
    setAsked(by)
  }
  const close = () => {
    asksOnMove.current = false
    clearTimeout(timer.current)
    setAsked(null)
  }
  const focusedRow = (selector: ':focus' | ':focus-visible') =>
    areaRef.current?.querySelector(`[data-submenu-row]${selector}`)
  const closeSoon = () =>
    after(LEAVE_MS, () => {
      // The keyboard is in the submenu: it closes when the focus leaves it.
      if (!focusedRow(':focus-visible')) close()
    })
  const isUnderMouse = () =>
    lastPointer.current?.type === 'mouse' &&
    !!areaRef.current?.matches(':hover')

  useEffect(() => () => clearTimeout(timer.current), [])
  // Open anyway, or on another page: closed until the pointer's next move.
  useEffect(() => {
    if (enabled && elsewhere === null) return
    close()
    asksOnMove.current = true
  }, [enabled, elsewhere])

  const isShown = shown !== null
  useEffect(() => {
    const onPointer = (event: globalThis.PointerEvent) => {
      const { clientX: x, clientY: y, pointerType: type } = event
      lastPointer.current = { x, y, type }
      const isElsewhere = !areaRef.current?.contains(event.target as Node)
      if (isShown && event.type === 'pointerdown' && isElsewhere) close()
    }
    document.addEventListener('pointermove', onPointer)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('pointermove', onPointer)
      document.removeEventListener('pointerdown', onPointer)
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
    event.clientX === lastPointer.current?.x &&
    event.clientY === lastPointer.current.y
  const askByHover = () => {
    asksOnMove.current = false
    clearTimeout(timer.current)
    if (!asked) after(HOVER_DELAY_MS, () => setAsked('hover'))
  }

  return {
    shown,
    show,
    close,
    isUnderMouse,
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
        if (shown) closeSoon()
        else close()
      },
      onBlur: (event: FocusEvent) => {
        if (!shown || areaRef.current?.contains(event.relatedTarget)) return
        if (!isUnderMouse()) closeSoon()
      },
    },
  }
}
