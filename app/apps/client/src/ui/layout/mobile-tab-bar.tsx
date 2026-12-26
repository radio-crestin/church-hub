import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useChatUnreadCount } from '~/features/chat'
import { usePathname } from '~/hooks/usePathname'
import { CountBadge } from '~/ui/badge'
import { useMobileTabs } from './use-mobile-tabs'
import { useSidebarItemClick } from '../sidebar/use-sidebar-item-click'

/** A tab's label where the sidebar's is too long for a fifth of a phone. */
const SHORT_LABEL_KEYS: Record<string, string> = {
  present: 'sidebar:tabs.present',
}

/**
 * The phone's main navigation, at the bottom where the thumb is: the pages
 * used during a service as tabs (`useMobileTabs`); every other page, settings
 * and the account open from the menu button at the top left of a page. Pages
 * hidden in the sidebar configuration or not permitted for this user get no
 * tab.
 */
export function MobileTabBar() {
  const { t } = useTranslation('sidebar')
  const pathname = usePathname()
  const tabs = useMobileTabs()
  const handleItemClick = useSidebarItemClick()
  const unreadMessages = useChatUnreadCount()

  return (
    <nav
      data-testid="mobile-tab-bar"
      className="flex h-14 bg-panel border-t border-line"
    >
      {tabs.map((item) => {
        const isActive =
          pathname === item.to || pathname.startsWith(`${item.to}/`)
        const Icon = item.icon
        return (
          <Link
            key={item.id}
            to={item.to}
            data-testid={`mobile-tab-${item.id}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={(e) => handleItemClick(item.to, e)}
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${
              isActive ? 'text-fg' : 'text-fg-hint'
            }`}
          >
            <span className="relative">
              <Icon size={20} strokeWidth={1.5} />
              {item.id === 'chat' && (
                <CountBadge
                  count={unreadMessages}
                  label={t('unread.count', { count: unreadMessages })}
                  size="small"
                  testId="mobile-tab-chat-unread"
                  className="absolute -top-1.5 -right-2.5"
                />
              )}
            </span>
            <span className="truncate max-w-full">
              {SHORT_LABEL_KEYS[item.id]
                ? t(SHORT_LABEL_KEYS[item.id])
                : item.label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
