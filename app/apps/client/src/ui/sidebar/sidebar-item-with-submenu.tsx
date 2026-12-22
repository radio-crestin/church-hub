import { useLocation } from '@tanstack/react-router'
import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { useIsPhone } from '~/hooks/useIsPhone'
import { submenuRows } from './moveInSubmenu'
import { SidebarItem } from './sidebar-item'
import { SidebarSubmenu } from './sidebar-submenu'
import { SidebarSubmenuToggle } from './sidebar-submenu-toggle'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'
import { useSubmenuHover } from './use-submenu-hover'

/**
 * A sidebar page with its submenu under its row: open while the page is on
 * screen, and on every other page while a mouse rests on the row or the
 * submenu. The chevron at its right opens or closes it until the next page;
 * a click on it while hovering keeps it open. While a row inside is current,
 * the open parent isn't marked selected too.
 *
 * Collapsed to icons, the sidebar has no room for the submenu: hovering the
 * row, or the right arrow on it, widens the sidebar (`onPeekChange`) for as
 * long as the submenu shows.
 */
export function SidebarItemWithSubmenu({
  submenuLabel,
  hasCurrentRow,
  renderRows,
  onNavigate,
  onPeekChange,
  isCollapsed,
  ...item
}: SidebarItemWithSubmenuProps) {
  const isPhone = useIsPhone()
  const isRail = isCollapsed && !isPhone
  const isHere = item.isActive
  const { pathname } = useLocation()
  // Its own page is one place, whatever view it shows.
  const place = isHere ? item.to : pathname
  const [state, setState] = useState({ place, open: isHere })
  if (state.place !== place) setState({ place, open: isHere })
  const isKeptOpen = state.open && !isRail
  const hover = useSubmenuHover(!isKeptOpen)
  const open = isKeptOpen || hover.shown !== null
  const setOpen = (next: boolean) => {
    hover.close()
    setState({ place, open: next })
  }

  const isPeeking = isRail && open
  useLayoutEffect(() => {
    if (!isPeeking) return
    onPeekChange(true)
    return () => onPeekChange(false)
  }, [isPeeking, onPeekChange])

  // Opened from the keyboard, its first row takes the focus.
  const focusFirst = hover.shown === 'keys'
  useEffect(() => {
    if (focusFirst) submenuRows(hover.areaRef.current)[0]?.focus()
  }, [focusFirst, hover.areaRef])

  const id = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const link = () => hover.areaRef.current?.querySelector('a')
  const showsCurrent = open && hasCurrentRow
  return (
    <div
      ref={hover.areaRef}
      {...hover.handlers}
      className="flex flex-col gap-0.5"
    >
      <div
        className="relative"
        onKeyDown={(event: KeyboardEvent) => {
          if (!isRail || event.key !== 'ArrowRight') return
          event.preventDefault()
          hover.showFromKeys()
        }}
      >
        <SidebarItem
          {...item}
          isCollapsed={isCollapsed && !isPeeking}
          isActive={isHere && !showsCurrent}
          isParentOfCurrent={isHere && showsCurrent}
          hasTrailingAction={!isRail}
          onClick={(event: MouseEvent<HTMLAnchorElement>) => {
            if (isHere && !isRail) setOpen(true)
            item.onClick?.(event)
          }}
        />
        {!isRail && (
          <SidebarSubmenuToggle
            ref={toggleRef}
            open={open}
            controls={id}
            label={submenuLabel}
            onOpenChange={(next) => setOpen(next || !isKeptOpen)}
          />
        )}
      </div>
      <SidebarSubmenu
        id={id}
        open={open}
        openedByHover={hover.shown === 'hover'}
        label={submenuLabel}
        onBack={() => {
          if (isRail) hover.close()
          const opener = isRail ? link() : toggleRef.current
          opener?.focus()
        }}
      >
        {renderRows(() => {
          if (isRail) hover.close()
          onNavigate()
        })}
      </SidebarSubmenu>
    </div>
  )
}
