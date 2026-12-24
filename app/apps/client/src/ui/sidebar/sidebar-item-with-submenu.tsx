import { useLocation } from '@tanstack/react-router'
import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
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
import { useSubmenuPlace } from './use-submenu-place'

/**
 * A sidebar page with its submenu, drawn over the sidebar so that no row
 * moves (`useSubmenuPlace`). With free space under the row it stays open
 * there while the page is on screen, and until the next page once its chevron
 * opened it. Without, and collapsed to icons, it lies over other rows, so it
 * shows only while in use: a mouse on it, a press, the keyboard. A mouse
 * resting on the row shows it on every other page too. While a row inside is
 * current, the open parent isn't marked selected too.
 */
export function SidebarItemWithSubmenu({
  submenuLabel,
  hasCurrentRow,
  renderRows,
  onNavigate,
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

  const submenuRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const submenuPlace = useSubmenuPlace(areaRef, submenuRef)
  const canStay = submenuPlace.fits && !isRail
  const stays = state.open && canStay
  const hover = useSubmenuHover(areaRef, !stays, isHere ? null : pathname)
  const open = stays || hover.shown !== null
  const setOpen = (next: boolean) => {
    setState({ place, open: next })
    if (next && !canStay) hover.show('press')
    else hover.close()
  }

  // Opened from the keyboard, its first row takes the focus.
  const focusFirst = hover.shown === 'keys'
  useEffect(() => {
    if (focusFirst) submenuRows(submenuRef.current)[0]?.focus()
  }, [focusFirst])

  const id = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const focusOpener = () =>
    (isRail ? areaRef.current?.querySelector('a') : toggleRef.current)?.focus()
  const showsCurrent = open && hasCurrentRow
  return (
    <div ref={areaRef} {...hover.handlers}>
      <div
        className="relative"
        onKeyDown={(event: KeyboardEvent) => {
          if (!isRail || event.key !== 'ArrowRight') return
          event.preventDefault()
          hover.show('keys')
        }}
      >
        <SidebarItem
          {...item}
          isCollapsed={isCollapsed}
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
            // A click while the mouse only hovers it keeps it open.
            onOpenChange={(next) => setOpen(next || hover.shown === 'hover')}
          />
        )}
      </div>
      <SidebarSubmenu
        ref={submenuRef}
        id={id}
        open={open}
        place={submenuPlace}
        label={submenuLabel}
        onBack={() => {
          if (isRail) hover.close()
          focusOpener()
        }}
      >
        {renderRows(() => {
          // Followed by touch or from the keyboard, it is done; a mouse on
          // it closes it by leaving, so a second click falls on nothing else.
          if (hover.shown && !hover.isUnderMouse()) {
            focusOpener()
            hover.close()
          }
          onNavigate()
        })}
      </SidebarSubmenu>
    </div>
  )
}
