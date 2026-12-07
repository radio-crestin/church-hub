import { Menu, X } from 'lucide-react'

import { MOBILE_MENU_ID } from './MobileMenu'
import { usePage } from '../PageContext'

/** Opens and closes the mobile menu; the script swaps its name and icon. */
export function MenuButton() {
  const { nav } = usePage().strings
  return (
    <button
      type="button"
      className="menu-button focus-ring"
      aria-expanded="false"
      aria-controls={MOBILE_MENU_ID}
      aria-label={nav.menu}
      data-menu-button
      data-label-open={nav.menu}
      data-label-close={nav.closeMenu}
    >
      <Menu
        size={20}
        strokeWidth={1.5}
        aria-hidden="true"
        className="menu-icon-open"
      />
      <X
        size={20}
        strokeWidth={1.5}
        aria-hidden="true"
        className="menu-icon-close"
      />
    </button>
  )
}
