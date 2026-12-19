import { useId, useRef } from 'react'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { SidebarItem } from './sidebar-item'
import { SidebarSubmenu } from './sidebar-submenu'
import { SidebarSubmenuToggle } from './sidebar-submenu-toggle'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'

/**
 * A sidebar row with its submenu under it, opened and closed from the
 * chevron at its right; open or closed is remembered for the person (key
 * `storageKey`). While a row inside is current, the open parent isn't
 * marked selected too.
 */
export function SidebarInlineSubmenuRow({
  storageKey,
  submenuLabel,
  hasCurrentRow,
  renderRows,
  onNavigate,
  ...item
}: SidebarItemWithSubmenuProps & { storageKey: string }) {
  const [open, setOpen] = usePersistedBoolean(storageKey, true)
  const id = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const showsCurrent = open && hasCurrentRow
  return (
    <>
      <div className="relative">
        <SidebarItem
          {...item}
          isActive={item.isActive && !showsCurrent}
          isParentOfCurrent={item.isActive && showsCurrent}
          hasTrailingAction
        />
        <SidebarSubmenuToggle
          ref={toggleRef}
          open={open}
          controls={id}
          label={submenuLabel}
          onOpenChange={setOpen}
        />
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
