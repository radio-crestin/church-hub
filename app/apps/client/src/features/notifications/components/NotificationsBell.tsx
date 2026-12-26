import { Link } from '@tanstack/react-router'
import { Bell } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { usePathname } from '~/hooks/usePathname'
import { sidebarHeaderIconClass } from '~/ui/sidebar/sidebarHeaderIconClass'
import { NotificationCorner } from './NotificationCorner'
import { useNotificationHistory } from '../hooks/useNotificationHistory'
import { useRecordAppUpdate } from '../hooks/useRecordAppUpdate'

interface NotificationsBellProps {
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void
}

/**
 * The bell beside the Settings gear in the sidebar's header, with a dot while something is
 * unread; it opens the notifications page. Also where new notifications pop
 * up from.
 */
export function NotificationsBell({ onClick }: NotificationsBellProps) {
  const { t } = useTranslation('sidebar')
  const pathname = usePathname()
  const { unreadCount } = useNotificationHistory()
  useRecordAppUpdate()

  const hasUnread = unreadCount > 0
  const label = hasUnread ? t('notifications.unread') : t('notifications.title')

  return (
    <>
      <Link
        to="/notifications"
        data-testid="sidebar-notifications-bell"
        aria-label={label}
        onClick={onClick}
        className={sidebarHeaderIconClass(pathname === '/notifications')}
      >
        <Bell size={18} strokeWidth={1.5} />
        {hasUnread && (
          <span
            data-testid="sidebar-notifications-dot"
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary ring-2 ring-panel"
          />
        )}
      </Link>
      <NotificationCorner />
    </>
  )
}
