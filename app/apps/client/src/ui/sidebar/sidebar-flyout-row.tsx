import type { KeyboardEvent } from 'react'

import { SidebarFlyout } from './sidebar-flyout'
import { SidebarItem } from './sidebar-item'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'
import { useSubmenuFlyout } from './use-submenu-flyout'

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
  const flyout = useSubmenuFlyout({ hoverDelayMs: 0, enabled: true })
  const link = () => flyout.rowRef.current?.querySelector('a')
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== link()) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      flyout.showFromKeys()
    } else if (event.key === 'Escape') flyout.close()
  }

  return (
    <div ref={flyout.rowRef} {...flyout.handlers} onKeyDown={onKeyDown}>
      <SidebarItem {...item} hideTooltip />
      <SidebarFlyout
        flyout={flyout}
        title={item.label}
        label={submenuLabel}
        onBack={() => {
          flyout.close()
          link()?.focus()
        }}
      >
        {renderRows('flyout', () => {
          flyout.close()
          onNavigate()
        })}
      </SidebarFlyout>
    </div>
  )
}
