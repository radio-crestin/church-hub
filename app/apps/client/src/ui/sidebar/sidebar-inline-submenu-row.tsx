import { useLocation } from '@tanstack/react-router'
import { type MouseEvent, useId, useRef, useState } from 'react'

import { SidebarFlyout } from './sidebar-flyout'
import { SidebarItem } from './sidebar-item'
import { SidebarSubmenu } from './sidebar-submenu'
import { SidebarSubmenuToggle } from './sidebar-submenu-toggle'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'
import { useSubmenuFlyout } from './use-submenu-flyout'

/** A pointer crossing the row on its way elsewhere is gone by then. */
const HOVER_DELAY_MS = 150

/**
 * A sidebar row with its submenu under it: open while the row's page is on
 * screen, closed on every other page. The chevron at its right opens or
 * closes it until the next page. While it is closed, a mouse resting on the
 * row shows the submenu beside it, so no other row moves. While a row inside
 * is current, the open parent isn't marked selected too.
 */
export function SidebarInlineSubmenuRow({
  submenuLabel,
  hasCurrentRow,
  renderRows,
  onNavigate,
  ...item
}: SidebarItemWithSubmenuProps) {
  const isHere = item.isActive
  const { pathname } = useLocation()
  // Its own page is one place, whatever view it shows.
  const place = isHere ? item.to : pathname
  const [state, setState] = useState({ place, open: isHere })
  if (state.place !== place) setState({ place, open: isHere })
  const { open } = state
  const flyout = useSubmenuFlyout({
    hoverDelayMs: HOVER_DELAY_MS,
    enabled: !open,
  })
  const setOpen = (next: boolean) => {
    flyout.close()
    setState({ place, open: next })
  }
  const id = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const showsCurrent = open && hasCurrentRow
  return (
    <>
      <div ref={flyout.rowRef} {...flyout.handlers} className="relative">
        <SidebarItem
          {...item}
          isActive={isHere && !showsCurrent}
          isParentOfCurrent={isHere && showsCurrent}
          hasTrailingAction
          onClick={(event: MouseEvent<HTMLAnchorElement>) => {
            flyout.close()
            if (isHere) setOpen(true)
            item.onClick?.(event)
          }}
        />
        <SidebarSubmenuToggle
          ref={toggleRef}
          open={open}
          controls={id}
          label={submenuLabel}
          onOpenChange={setOpen}
        />
        <SidebarFlyout
          flyout={flyout}
          title={item.label}
          label={submenuLabel}
          onBack={() => {
            flyout.close()
            toggleRef.current?.focus()
          }}
        >
          {renderRows('flyout', () => {
            flyout.close()
            onNavigate()
          })}
        </SidebarFlyout>
      </div>
      <SidebarSubmenu
        id={id}
        open={open}
        label={submenuLabel}
        onBack={() => toggleRef.current?.focus()}
      >
        {renderRows('inline', onNavigate)}
      </SidebarSubmenu>
    </>
  )
}
