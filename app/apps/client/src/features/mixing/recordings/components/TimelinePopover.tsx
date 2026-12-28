import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
} from 'react'

import { createPagePortal } from '~/features/kept-pages'
import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useIsPhone } from '~/hooks/useIsPhone'

interface TimelinePopoverProps {
  panel: RefObject<HTMLDivElement | null>
  /** Where on the screen its corner goes, moved in where it would not fit. */
  point: { x: number; y: number }
  label: string
  testId: string
  onEscape: () => void
  onPressOutside: (event: PointerEvent) => void
  children: ReactNode
}

const WIDTH = 320
const GAP = 8

/** A small panel over the timeline, at a point of it. */
export function TimelinePopover({
  panel,
  point,
  label,
  testId,
  onEscape,
  onPressOutside,
  children,
}: TimelinePopoverProps) {
  const isPhone = useIsPhone()
  useCloseOnEscape(true, onEscape)

  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) onPressOutside(event)
    }
    document.addEventListener('pointerdown', onPress, true)
    return () => document.removeEventListener('pointerdown', onPress, true)
  }, [panel, onPressOutside])

  // As tall as what is in it, so measured each time.
  useLayoutEffect(() => {
    const box = panel.current
    if (!box) return
    const lowest = window.innerHeight - box.offsetHeight - GAP
    // On a phone the keyboard takes the lower half of the screen.
    const top = Math.min(point.y, isPhone ? window.innerHeight * 0.4 : lowest)
    box.style.top = `${Math.max(GAP, top)}px`
  })

  const width = Math.min(WIDTH, window.innerWidth - GAP * 2)
  return createPagePortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      data-testid={testId}
      className="fixed z-[60] flex max-h-[50dvh] flex-col gap-2 overflow-y-auto rounded-[10px] border border-line bg-panel p-3 shadow-popover outline-none scrollbar-thin"
      style={{
        width,
        left: Math.max(GAP, Math.min(point.x, window.innerWidth - width - GAP)),
      }}
    >
      {children}
    </div>,
    document.body,
  )
}
