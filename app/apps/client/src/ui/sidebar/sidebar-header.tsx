import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { AppMark } from '../brand/AppMark'

interface SidebarHeaderProps {
  /** Collapsed applies on desktop only; the phone menu always shows the name. */
  isCollapsed: boolean
  /** The notifications bell, the Settings gear (and the phone menu's close button), at the right of the name. */
  action?: ReactNode
}

/**
 * The sidebar's top: the app mark and name (on the web app, a link to the
 * site's home page, the landing), then the bell, the Settings gear and,
 * on a phone, the menu's close button.
 */
export function SidebarHeader({ isCollapsed, action }: SidebarHeaderProps) {
  const { t } = useTranslation('sidebar')
  const brand = (
    <>
      <AppMark size={24} />
      <span
        className={`ml-1 flex-1 truncate text-sm font-semibold tracking-[-0.01em] text-fg ${
          isCollapsed ? 'md:hidden' : ''
        }`}
      >
        Church Hub
      </span>
    </>
  )
  return (
    <div
      className={`flex h-14 shrink-0 items-center gap-1.5 border-b border-line pl-5 pr-3 ${
        isCollapsed
          ? 'md:h-auto md:flex-col md:justify-center md:gap-2 md:px-0 md:py-3'
          : ''
      }`}
    >
      {isWebApp ? (
        <a
          href="/"
          aria-label={t('homePage')}
          data-tooltip={t('homePage')}
          className={`-m-1 flex min-w-0 flex-1 items-center gap-1.5 rounded-lg p-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
            isCollapsed ? 'md:flex-none' : ''
          }`}
          data-testid="sidebar-home-link"
        >
          {brand}
        </a>
      ) : (
        brand
      )}
      {action}
    </div>
  )
}
