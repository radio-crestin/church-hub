import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { useMediaQuery } from '~/hooks/useMediaQuery'

const PANEL_MIN_WIDTH = 288
const PANEL_GAP = 8
const VIEWPORT_MARGIN = 8

interface Place {
  bottom: number
  left: number
  width: number
}

/** Above the trigger, as wide as the sidebar (never narrower than the floor), kept on screen. */
function placeAbove(trigger: HTMLElement): Place {
  const box = trigger.getBoundingClientRect()
  const sidebar = trigger.closest('aside')?.getBoundingClientRect().width ?? 0
  const width = Math.min(
    Math.max(sidebar - 16, PANEL_MIN_WIDTH),
    window.innerWidth - 2 * VIEWPORT_MARGIN,
  )
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(box.left, window.innerWidth - width - VIEWPORT_MARGIN),
  )
  return { bottom: window.innerHeight - box.top + PANEL_GAP, left, width }
}

interface ChurchMenuSurfaceProps {
  trigger: RefObject<HTMLElement | null>
  label: string
  onClose: () => void
  children: ReactNode
}

/**
 * Where the church menu opens: a popover above its trigger on a desktop,
 * growing upward; a bottom sheet on a phone, under the thumb, whether or
 * not the sidebar's drawer is open. A tap outside closes it.
 */
export function ChurchMenuSurface({
  trigger,
  label,
  onClose,
  children,
}: ChurchMenuSurfaceProps) {
  const isPhone = !useMediaQuery('(min-width: 768px)')
  const [place, setPlace] = useState<Place | null>(null)

  useLayoutEffect(() => {
    const element = trigger.current
    if (isPhone || !element) return
    const update = () => setPlace(placeAbove(element))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [isPhone, trigger])

  const surface = isPhone
    ? 'inset-x-0 bottom-0 max-h-[85dvh] rounded-t-xl border-t p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]'
    : 'max-h-[min(36rem,calc(100dvh-5rem))] rounded-[10px] border p-1'

  return createPortal(
    <>
      <div
        className={`fixed inset-0 z-[60] ${isPhone ? 'bg-black/50' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label={label}
        className={`fixed z-[61] flex flex-col border-line bg-panel shadow-popover ${surface}`}
        style={isPhone ? undefined : (place ?? { visibility: 'hidden' })}
        data-testid="church-menu-panel"
      >
        {children}
      </div>
    </>,
    document.body,
  )
}
