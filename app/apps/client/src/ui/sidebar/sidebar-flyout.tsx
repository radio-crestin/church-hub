import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { moveInSubmenu, submenuRows } from './moveInSubmenu'
import type { useSubmenuFlyout } from './use-submenu-flyout'

interface SidebarFlyoutProps {
  /** Its row, its panel and whether it shows. */
  flyout: ReturnType<typeof useSubmenuFlyout>
  /** The page's name, at its top. */
  title: string
  /** The submenu's name for assistive technology ("Mixing views"). */
  label: string
  /** Escape or the left arrow: closed, the focus back on its row. */
  onBack: () => void
  children: ReactNode
}

/** A sidebar row's submenu, beside the row while `flyout` shows it. */
export function SidebarFlyout(props: SidebarFlyoutProps) {
  return props.flyout.shown ? <SidebarFlyoutPanel {...props} /> : null
}

/**
 * It shows at once, with no motion (it opens on hover), all of it inside the
 * window. Its left padding touches the row, so the pointer crosses into it
 * without closing it.
 */
function SidebarFlyoutPanel({
  flyout: { rowRef, panelRef, shown },
  title,
  label,
  onBack,
  children,
}: SidebarFlyoutProps) {
  const [place, setPlace] = useState<{ top: number; left: number }>()

  useLayoutEffect(() => {
    if (!rowRef.current) return
    const row = rowRef.current.getBoundingClientRect()
    const height = panelRef.current?.offsetHeight ?? 0
    setPlace({
      top: Math.max(8, Math.min(row.top - 4, window.innerHeight - 8 - height)),
      left: row.right,
    })
  }, [rowRef, panelRef])

  // Opened from the keyboard, its first row takes the focus.
  const focusFirst = shown === 'keys'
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
      <div className="flex max-h-[calc(100dvh-1rem)] min-w-52 flex-col gap-0.5 overflow-y-auto rounded-[10px] border border-line bg-panel p-1 shadow-popover">
        <p className="px-2.5 pt-1.5 pb-1 text-[13px] font-medium text-fg">
          {title}
        </p>
        {children}
      </div>
    </div>,
    document.body,
  )
}
