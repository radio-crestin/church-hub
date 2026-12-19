import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { moveInSubmenu, submenuRows } from './moveInSubmenu'

interface SidebarFlyoutProps {
  /** The collapsed sidebar's row it opens from. */
  anchor: HTMLElement
  /** The page's name, at its top. */
  title: string
  /** The submenu's name for assistive technology ("Mixing views"). */
  label: string
  /** Opened from the keyboard: its first row takes the focus. */
  focusFirst: boolean
  /** Escape or the left arrow: closed, the focus back on its row. */
  onBack: () => void
  panelRef: RefObject<HTMLDivElement | null>
  children: ReactNode
}

/**
 * A collapsed sidebar row's submenu, beside the row: it shows at once, with
 * no motion (it opens on hover). Its left padding touches the row, so the
 * pointer crosses into it without closing it.
 */
export function SidebarFlyout({
  anchor,
  title,
  label,
  focusFirst,
  onBack,
  panelRef,
  children,
}: SidebarFlyoutProps) {
  const [place, setPlace] = useState<{ top: number; left: number }>()

  useLayoutEffect(() => {
    const row = anchor.getBoundingClientRect()
    const height = panelRef.current?.offsetHeight ?? 0
    setPlace({
      top: Math.max(8, Math.min(row.top - 4, window.innerHeight - 8 - height)),
      left: row.right,
    })
  }, [anchor, panelRef])

  useEffect(() => {
    if (focusFirst && place) submenuRows(panelRef.current)[0]?.focus()
  }, [focusFirst, place, panelRef])

  return createPortal(
    <div
      ref={panelRef}
      role="group"
      aria-label={label}
      data-testid="sidebar-flyout"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onBack()
        } else moveInSubmenu(event, onBack)
      }}
      style={place ?? { visibility: 'hidden' }}
      className="fixed z-50 pl-1.5"
    >
      <div className="flex min-w-52 flex-col gap-0.5 rounded-[10px] border border-line bg-panel p-1 shadow-popover">
        <p className="px-2.5 pt-1.5 pb-1 text-[13px] font-medium text-fg">
          {title}
        </p>
        {children}
      </div>
    </div>,
    document.body,
  )
}
