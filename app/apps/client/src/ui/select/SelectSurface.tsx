import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { type ListBoxPlace, placeListBox } from './placeListBox'
import { SelectSheetHeader } from './SelectSheetHeader'

interface SelectSurfaceProps {
  anchor: RefObject<HTMLElement | null>
  asSheet: boolean
  /** The field's name, the sheet's title. */
  title?: string
  onClose: () => void
  /** Keys pressed while the sheet itself has focus. */
  onSheetKeyDown: (event: KeyboardEvent) => void
  children: ReactNode
}

/**
 * Measured before it's placed: unseen, but still focusable (unlike
 * `visibility: hidden`), so the search box can take focus right away.
 */
const UNPLACED = {
  top: 0,
  left: 0,
  opacity: 0,
  pointerEvents: 'none' as const,
}

/**
 * Inside a modal <dialog> the list must render in the dialog itself: the
 * dialog sits in the browser's top layer, above anything portalled to body.
 */
function portalTarget(anchor: HTMLElement | null): HTMLElement {
  return anchor?.closest('dialog') ?? document.body
}

function isOffScreen(box: DOMRect) {
  return box.bottom < 0 || box.top > window.innerHeight
}

/** Keeps the popover against its trigger; closes it once the trigger scrolls out of view. */
function usePlacement(
  anchor: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  onClose: () => void,
) {
  const [place, setPlace] = useState<ListBoxPlace | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useLayoutEffect(() => {
    if (!enabled) return
    const update = () => {
      const trigger = anchor.current
      if (!trigger || !panel.current) return
      const box = trigger.getBoundingClientRect()
      if (isOffScreen(box)) return onCloseRef.current()
      const viewport = { width: window.innerWidth, height: window.innerHeight }
      setPlace(placeListBox(box, panel.current.scrollWidth, viewport))
    }
    update()
    const onScroll = (event: Event) => {
      if (panel.current?.contains(event.target as Node)) return
      update()
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [anchor, panel, enabled])
  return place
}

function useCloseOnPressOutside(
  anchor: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (panel.current?.contains(target) || anchor.current?.contains(target))
        return
      // The sheet's backdrop closes it on click, so the tap can't land on
      // whatever is under it once it's gone.
      if ((target as Element).closest?.('[data-select-backdrop]')) return
      onCloseRef.current()
    }
    document.addEventListener('pointerdown', closeIfOutside, true)
    return () =>
      document.removeEventListener('pointerdown', closeIfOutside, true)
  }, [anchor, panel])
}

/**
 * Where an open Select's list shows: a popover under (or above) its trigger
 * on a desktop; on a phone, a modal bottom sheet titled with the field it
 * fills, over a dimmed backdrop and clear of the home indicator. Focus moves
 * into the sheet, so a screen reader lands on it. A press outside closes it.
 */
export function SelectSurface({
  anchor,
  asSheet,
  title,
  onClose,
  onSheetKeyDown,
  children,
}: SelectSurfaceProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const place = usePlacement(anchor, panelRef, !asSheet, onClose)
  useCloseOnPressOutside(anchor, panelRef, onClose)

  useEffect(() => {
    if (asSheet) panelRef.current?.focus()
  }, [asSheet])

  if (asSheet) {
    return createPagePortal(
      <>
        <div
          data-select-backdrop
          className="fixed inset-0 z-[9998] touch-none bg-black/50"
          aria-hidden="true"
          onClick={onClose}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          onKeyDown={(event) =>
            event.target === event.currentTarget && onSheetKeyDown(event)
          }
          className="fixed inset-x-0 bottom-0 z-[9999] flex max-h-[70dvh] flex-col overflow-hidden rounded-t-xl border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] shadow-popover outline-none"
        >
          <SelectSheetHeader title={title} onClose={onClose} />
          {children}
        </div>
      </>,
      portalTarget(anchor.current),
    )
  }

  return createPagePortal(
    <div
      ref={panelRef}
      className="fixed z-[9999] flex flex-col overflow-hidden rounded-[10px] border border-line bg-panel shadow-popover"
      style={place ?? UNPLACED}
    >
      {children}
    </div>,
    portalTarget(anchor.current),
  )
}
