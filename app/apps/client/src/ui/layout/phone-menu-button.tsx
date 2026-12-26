import { Menu } from 'lucide-react'
import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'

import { useChatUnreadCount } from '~/features/chat'
import { useMobileTabs } from './use-mobile-tabs'

interface PhoneMenu {
  isOpen: boolean
  open: () => void
  /** Counts a page's top bar while it is drawn; returns its removal. */
  onBarMount: () => () => void
}

/** The phone's menu drawer, as AppLayout holds it (none outside the app). */
export const PhoneMenuContext = createContext<PhoneMenu | null>(null)

/**
 * The menu button at the start of a phone's top bar (PhoneTopBar): it opens
 * the menu drawer (every page without a tab, settings, the account), as a
 * swipe from the screen's left edge does. A dot on it while messages wait
 * unread and Messages has no tab of its own.
 */
export function PhoneMenuButton() {
  const { t } = useTranslation('sidebar')
  const menu = useContext(PhoneMenuContext)
  const tabs = useMobileTabs()
  const unreadMessages = useChatUnreadCount()
  if (!menu) return null
  const unread = unreadMessages > 0 && !tabs.some((tab) => tab.id === 'chat')
  return (
    <button
      type="button"
      onClick={menu.open}
      aria-label={t(unread ? 'actions.openMenuUnread' : 'actions.openMenu')}
      aria-expanded={menu.isOpen}
      data-testid="phone-menu-button"
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-fg transition-colors active:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Menu size={22} strokeWidth={1.6} />
      {unread && (
        <span
          aria-hidden
          data-testid="phone-menu-unread"
          className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-panel"
        />
      )}
    </button>
  )
}
