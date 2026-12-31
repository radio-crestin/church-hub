import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'

/** How long the pointer may be off the button and the panel before it closes. */
const HOVER_GRACE_MS = 200

const FOCUSABLE = 'input, button, [href], [tabindex]:not([tabindex="-1"])'

const isMouse = (event: PointerEvent) => event.pointerType === 'mouse'

/**
 * A popover opened from a button: where the button was when it opened (to
 * place the panel from), and the refs to put on both. A press outside them,
 * or Escape, closes it.
 *
 * With `hover`, a mouse opens it by resting on the button and closes it by
 * leaving both the button and the panel (after a short grace, so it can
 * cross the gap, and never while it drags inside the panel, however far the
 * drag goes); keyboard focus opens it, Tab goes into it and back out to the
 * button, Escape closes it. A touch screen taps it open, and a tap outside
 * closes it. Spread `buttonProps` and `panelProps` on the two.
 *
 * With `sharesEscape`, Escape closes it only when the focus is in it: a mouse
 * that merely rests there doesn't keep the key from the page.
 */
export function useAnchoredPopover({
  hover = false,
  sharesEscape = false,
} = {}) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dragging = useRef(false)
  const resting = useRef(false)
  const lastPointer = useRef('mouse')
  const refocusing = useRef(false)

  const isInside = (target: EventTarget | null) =>
    target instanceof Node &&
    !!(
      panelRef.current?.contains(target) || buttonRef.current?.contains(target)
    )

  const anchorRect = () => buttonRef.current?.getBoundingClientRect() ?? null
  const open = () => {
    clearTimeout(closeTimer.current)
    setAnchor((current) => current ?? anchorRect())
  }
  const close = () => {
    clearTimeout(closeTimer.current)
    setAnchor(null)
  }
  const toggle = () => {
    clearTimeout(closeTimer.current)
    setAnchor((current) => (current ? null : anchorRect()))
  }
  const closeSoon = () => {
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => setAnchor(null), HOVER_GRACE_MS)
  }
  /** Back on the button, without its focus opening the panel again. */
  const closeToButton = () => {
    close()
    refocusing.current = true
    buttonRef.current?.focus()
    refocusing.current = false
  }

  useEffect(() => () => clearTimeout(closeTimer.current), [])

  useEffect(() => {
    if (!anchor) return
    const closeOutside = (event: Event) => {
      if (!isInside(event.target)) setAnchor(null)
    }
    // A drag that ends outside both closes it then, not while it moved.
    const endDrag = (event: Event) => {
      if (!dragging.current) return
      dragging.current = false
      if (hover && !isInside(event.target)) closeSoon()
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
    }
  }, [anchor, hover])
  // Focus goes back to the button only from inside: never taken from elsewhere.
  useCloseOnEscape(
    !!anchor,
    () => (isInside(document.activeElement) ? closeToButton() : close()),
    () => !sharesEscape || isInside(document.activeElement),
  )

  const rest = (event: PointerEvent) => {
    if (isMouse(event)) resting.current = true
  }
  const leave = (event: PointerEvent) => {
    if (!isMouse(event)) return
    resting.current = false
    if (!dragging.current) closeSoon()
  }
  // A mouse still on it keeps it open, whatever the focus does.
  const leaveFocus = (event: FocusEvent) => {
    if (!isInside(event.relatedTarget) && !resting.current) closeSoon()
  }
  const focusables = () => [
    ...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
  ]

  const buttonProps = hover
    ? {
        onPointerEnter: (event: PointerEvent) => {
          rest(event)
          if (isMouse(event)) open()
        },
        onPointerLeave: leave,
        onPointerDown: (event: PointerEvent) => {
          lastPointer.current = event.pointerType
        },
        // A mouse already opened it by resting on it: its click keeps it open.
        onClick: () => (lastPointer.current === 'mouse' ? open() : toggle()),
        onFocus: (event: FocusEvent<HTMLButtonElement>) => {
          if (
            !refocusing.current &&
            event.currentTarget.matches(':focus-visible')
          )
            open()
        },
        onBlur: leaveFocus,
        onKeyDown: (event: KeyboardEvent) => {
          lastPointer.current = 'keyboard'
          if (event.key !== 'Tab' || event.shiftKey || !anchor) return
          const [first] = focusables()
          if (!first) return
          event.preventDefault()
          first.focus()
        },
      }
    : { onClick: toggle }

  const panelProps = hover
    ? {
        onPointerEnter: (event: PointerEvent) => {
          rest(event)
          clearTimeout(closeTimer.current)
        },
        onPointerLeave: leave,
        onPointerDown: () => {
          dragging.current = true
          clearTimeout(closeTimer.current)
        },
        onFocus: () => clearTimeout(closeTimer.current),
        onBlur: leaveFocus,
        // The panel sits at the end of the page: Tab past either end of it
        // goes back to the button rather than off the page.
        onKeyDown: (event: KeyboardEvent) => {
          if (event.key !== 'Tab') return
          const items = focusables()
          const edge = event.shiftKey ? items[0] : items.at(-1)
          if (document.activeElement !== edge) return
          event.preventDefault()
          closeToButton()
        },
      }
    : {}

  return { anchor, toggle, close, buttonRef, panelRef, buttonProps, panelProps }
}
