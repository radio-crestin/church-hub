import { Link, useLocation } from '@tanstack/react-router'
import { Settings } from 'lucide-react'
import type { HTMLAttributes, MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { NativeWindowSettings } from '~/features/sidebar-config/types'
import { sidebarHeaderIconClass } from './sidebarHeaderIconClass'
import { useSidebarLinkHandlers } from './use-sidebar-link-handlers'

interface SidebarSettingsButtonProps {
  /** The right-click menu (open in a new window), as on the page rows. */
  menuTriggerProps: HTMLAttributes<HTMLElement>
  nativeWindowSettings?: NativeWindowSettings
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void
}

/**
 * Settings, a gear beside the bell in the sidebar's header, selected on any
 * settings page; a middle click opens it elsewhere, as on the page rows.
 */
export function SidebarSettingsButton({
  menuTriggerProps,
  nativeWindowSettings,
  onClick,
}: SidebarSettingsButtonProps) {
  const { t } = useTranslation('sidebar')
  const { pathname } = useLocation()
  const isActive = pathname === '/settings' || pathname.startsWith('/settings/')
  const label = t('navigation.settings')
  const linkHandlers = useSidebarLinkHandlers(
    { pageId: 'settings', label, to: '/settings', nativeWindowSettings },
    onClick,
  )

  return (
    <Link
      to="/settings"
      {...menuTriggerProps}
      {...linkHandlers}
      data-testid="sidebar-link-settings"
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      title={label}
      className={`${sidebarHeaderIconClass(isActive)} [-webkit-touch-callout:none]`}
    >
      <Settings size={18} strokeWidth={1.5} />
    </Link>
  )
}
