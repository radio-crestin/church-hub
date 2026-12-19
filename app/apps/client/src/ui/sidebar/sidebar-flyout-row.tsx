import { type KeyboardEvent, useRef, useState } from 'react'

import { SidebarFlyout } from './sidebar-flyout'
import { SidebarItem } from './sidebar-item'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'

/**
 * A collapsed sidebar's row whose submenu opens beside it: on hover with a
 * mouse, or with the right arrow from the row (its first row focused). It
 * closes when the pointer or the focus leaves both.
 */
export function SidebarFlyoutRow({
  submenuLabel,
  renderRows,
  onNavigate,
  hasCurrentRow: _hasCurrentRow,
  ...item
}: SidebarItemWithSubmenuProps) {
  const rowRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<'hover' | 'keys' | null>(null)
  const close = () => setShown(null)
  const backToRow = () => {
    close()
    rowRef.current?.querySelector('a')?.focus()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== rowRef.current?.querySelector('a')) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      setShown('keys')
    } else if (event.key === 'Escape' && shown) close()
  }
  const inside = (node: EventTarget | null) =>
    node instanceof Node &&
    (rowRef.current?.contains(node) || panelRef.current?.contains(node))

  return (
    <div
      ref={rowRef}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setShown((now) => now ?? 'hover')
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse' && !inside(event.relatedTarget))
          close()
      }}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!inside(event.relatedTarget)) close()
      }}
    >
      <SidebarItem {...item} hideTooltip />
      {shown && rowRef.current && (
        <SidebarFlyout
          anchor={rowRef.current}
          title={item.label}
          label={submenuLabel}
          focusFirst={shown === 'keys'}
          onBack={backToRow}
          panelRef={panelRef}
        >
          {renderRows('flyout', () => {
            close()
            onNavigate()
          })}
        </SidebarFlyout>
      )}
    </div>
  )
}
