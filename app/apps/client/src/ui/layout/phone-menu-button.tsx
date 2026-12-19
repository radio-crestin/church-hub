import { Menu } from 'lucide-react'
import { createContext, useContext, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useChatUnreadCount } from '~/features/chat'
import { useMobileTabs } from './use-mobile-tabs'

interface PhoneMenu {
  isOpen: boolean
  open: () => void
  /** Counts a page's button while it is drawn; returns its removal. */
  onButtonMount: () => () => void
}

/** The phone's menu drawer, as AppLayout holds it (none outside the app). */
export const PhoneMenuContext = createContext<PhoneMenu | null>(null)

/**
 * The menu button at the left of a page's top bar, on a phone only: it opens
 * the menu drawer (every page without a tab, settings, the account), as a
 * swipe from the screen's left edge does. A 44px raised square like the
 * header's actions, so it reads as a button; a dot on it while messages wait
 * unread and Messages has no tab of its own.
 */
export function PhoneMenuButton({
  standalone = false,
}: {
  /** The layout's own, above a page with no title row: it isn't counted. */
  standalone?: boolean
}) {
  const { t } = useTranslation('sidebar')
  const menu = useContext(PhoneMenuContext)
  const tabs = useMobileTabs()
  const unreadMessages = useChatUnreadCount()
  const onButtonMount = standalone ? undefined : menu?.onButtonMount
  // Before the first paint, so the layout's own never flashes in.
  useLayoutEffect(() => onButtonMount?.(), [onButtonMount])
  if (!menu) return null
  const unread = unreadMessages > 0 && !tabs.some((tab) => tab.id === 'chat')
  return (
    <button
      type="button"
      onClick={menu.open}
      aria-label={t(unread ? 'actions.openMenuUnread' : 'actions.openMenu')}
      aria-expanded={menu.isOpen}
      data-testid="phone-menu-button"
      className="md:hidden relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors active:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Menu size={20} strokeWidth={1.75} />
      {unread && (
        <span
          aria-hidden
          data-testid="phone-menu-unread"
          className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-app"
        />
      )}
    </button>
  )
}
