import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useMenuArrowKeys } from '~/hooks/useMenuArrowKeys'
import { type AnchoredMenuPlacement, placeMenuAtButton } from './placeMenu'

interface MenuPopoverProps {
  /** The button that opened it. */
  anchor: RefObject<HTMLButtonElement | null>
  label: string
  /** The side it opens to when there is room; it takes the other when not. */
  prefer: 'up' | 'down'
  /** Which edge of the button it lines up with. */
  align: 'start' | 'end'
  /** A sheet at the bottom of the window, in thumb's reach, over a dimmed page, instead. */
  asSheet: boolean
  /** The popover's width. */
  widthClass: string
  onClose: () => void
  children: ReactNode
}

/** Laid out so it can be measured, but not shown yet; opacity, so it can still take focus. */
const UNPLACED = { top: 0, left: 0, opacity: 0 }

/**
 * A button's menu, drawn over the page rather than inside the panel the
 * button is in, so no panel cuts it off. Focus moves into it, the arrows walk
 * it, and Escape or Tab puts focus back on the button; so does a choice made
 * from the keyboard. A press outside closes it, as does its button being
 * hidden or leaving the window.
 */
export function MenuPopover({
  anchor,
  label,
  prefer,
  align,
  asSheet,
  widthClass,
  onClose,
  children,
}: MenuPopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<AnchoredMenuPlacement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const focusButton = () => anchor.current?.focus({ preventScroll: true })

  useCloseOnEscape(true, () => {
    focusButton()
    onClose()
  })
  useMenuArrowKeys(true, panelRef)

  useEffect(() => {
    // The sheet's backdrop closes it on click, so the tap that does it can't
    // land on what is under it (a slide, which would go on the screens).
    if (asSheet) return
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      // A press on the button is its own click's to answer.
      if (anchor.current?.contains(target)) return
      onCloseRef.current()
    }
    document.addEventListener('pointerdown', closeOutside, true)
    return () => document.removeEventListener('pointerdown', closeOutside, true)
  }, [anchor, asSheet])

  useLayoutEffect(() => {
    if (asSheet) return
    const update = () => {
      const button = anchor.current?.getBoundingClientRect()
      const panel = panelRef.current
      if (!button || !panel) return
      const isHidden = button.width === 0
      if (isHidden || button.bottom < 0 || button.top > window.innerHeight)
        return onCloseRef.current()
      const borders = panel.offsetHeight - panel.clientHeight
      setPlace(
        placeMenuAtButton(
          button,
          {
            width: panel.offsetWidth,
            height: panel.scrollHeight + borders,
          },
          { width: window.innerWidth, height: window.innerHeight },
          { prefer, align },
        ),
      )
    }
    update()
    const onScroll = (event: Event) => {
      if (!panelRef.current?.contains(event.target as Node)) update()
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', onScroll, true)
    // A pinned stage hides its buttons as it shrinks, after the scroll.
    const buttonSize = new ResizeObserver(update)
    if (anchor.current) buttonSize.observe(anchor.current)
    return () => {
      buttonSize.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [anchor, asSheet, prefer, align])

  // In a menu too short for its rows, the one with focus is in view.
  const isPlaced = place !== null
  useEffect(() => {
    if (isPlaced && panelRef.current?.contains(document.activeElement))
      document.activeElement?.scrollIntoView({ block: 'nearest' })
  }, [isPlaced])

  return createPortal(
    <>
      {asSheet && (
        <div
          data-menu-backdrop
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-[9998] touch-none bg-black/50"
        />
      )}
      <div
        ref={panelRef}
        role="menu"
        aria-label={label}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return
          // From the button, the browser goes on to what comes after it.
          focusButton()
          onClose()
        }}
        // A click the keyboard made (`detail` 0).
        onClickCapture={(event) => event.detail === 0 && focusButton()}
        style={asSheet ? undefined : (place ?? UNPLACED)}
        className={`fixed z-[9999] overflow-y-auto overscroll-contain scrollbar-thin rounded-[10px] border border-line bg-panel p-1 shadow-popover ${
          asSheet
            ? 'inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] max-h-[70dvh]'
            : widthClass
        }`}
      >
        {children}
      </div>
    </>,
    // A modal <dialog> is in the browser's top layer, above the body.
    anchor.current?.closest('dialog') ?? document.body,
  )
}
