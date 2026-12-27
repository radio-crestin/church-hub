import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { useIsPhone } from '~/hooks/useIsPhone'

const PANEL_MIN_WIDTH = 320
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
  const isPhone = useIsPhone()
  const [place, setPlace] = useState<Place | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Once shown, keyboard focus goes into the menu (its search, on a
  // desktop; a phone's keyboard stays down): Tab then walks its items,
  // not the page under it.
  const shown = isPhone || place !== null
  useEffect(() => {
    const panel = panelRef.current
    if (!shown || !panel) return
    const search = panel.querySelector<HTMLInputElement>('input[type="search"]')
    ;(isPhone ? null : search)?.focus()
    if (!panel.contains(document.activeElement)) panel.focus()
  }, [shown, isPhone])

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

  return createPagePortal(
    <>
      <div
        className={`fixed inset-0 z-[60] ${isPhone ? 'bg-black/50' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        className={`fixed z-[61] flex flex-col border-line bg-panel shadow-popover outline-none ${surface}`}
        style={isPhone ? undefined : (place ?? { visibility: 'hidden' })}
        data-testid="church-menu-panel"
      >
        {children}
      </div>
    </>,
    document.body,
  )
}
