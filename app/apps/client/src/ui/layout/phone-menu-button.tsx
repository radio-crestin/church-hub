import { Menu } from 'lucide-react'
import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'

interface PhoneMenu {
  isOpen: boolean
  open: () => void
}

/** The phone's menu drawer, as AppLayout holds it (none outside the app). */
export const PhoneMenuContext = createContext<PhoneMenu | null>(null)

/**
 * The menu button at the left of a page's top bar, on a phone only: it opens
 * the menu drawer, as a swipe from the screen's left edge does.
 */
export function PhoneMenuButton() {
  const { t } = useTranslation('sidebar')
  const menu = useContext(PhoneMenuContext)
  if (!menu) return null
  return (
    <button
      type="button"
      onClick={menu.open}
      aria-label={t('actions.openMenu')}
      aria-expanded={menu.isOpen}
      data-testid="phone-menu-button"
      className="md:hidden -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Menu size={20} strokeWidth={1.5} />
    </button>
  )
}
