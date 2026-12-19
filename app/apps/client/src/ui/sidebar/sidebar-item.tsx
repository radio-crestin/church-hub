import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

import type { NativeWindowSettings } from '~/features/sidebar-config/types'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { UnreadBadge } from './unread-badge'
import { UnreadDot } from './unread-dot'
import { useSidebarLinkHandlers } from './use-sidebar-link-handlers'
import { useUnreadLabel } from './use-unread-label'

interface SidebarItemProps {
  icon: LucideIcon
  label: string
  to: string
  isCollapsed: boolean
  isActive: boolean
  className?: string
  disabled?: boolean
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void
  shortcut?: string
  /** Page ID for window management */
  pageId: string
  /** Native window settings for this page */
  nativeWindowSettings?: NativeWindowSettings
  /** Icon name for custom pages (used for window icon) */
  iconName?: string
  /** External URL for custom pages (loaded directly in native window) */
  externalUrl?: string
  /** Custom icon URL (base64 data URL) for favicon */
  customIconUrl?: string
  /** Opens the page's right-click menu (right-click, long press, Menu key). */
  menuTriggerProps?: React.HTMLAttributes<HTMLElement>
  /** Unread count the page shows in its title ("3", "99+"), if any. */
  unreadCount?: string
  /** One of its submenu's rows is the current place: it shows as their parent, not selected. */
  isParentOfCurrent?: boolean
  /** Leaves room on the right for a button over the row (a submenu's toggle). */
  hasTrailingAction?: boolean
  /** No tooltip when collapsed: a flyout names it instead. */
  hideTooltip?: boolean
}

export function SidebarItem({
  icon: Icon,
  label,
  to,
  isCollapsed,
  isActive,
  className = '',
  disabled = false,
  onClick,
  shortcut,
  pageId,
  nativeWindowSettings,
  iconName,
  externalUrl,
  customIconUrl,
  menuTriggerProps,
  unreadCount,
  isParentOfCurrent = false,
  hasTrailingAction = false,
  hideTooltip = false,
}: SidebarItemProps) {
  const unreadLabel = useUnreadLabel(unreadCount)
  const linkHandlers = useSidebarLinkHandlers(
    {
      pageId,
      label,
      to,
      nativeWindowSettings,
      iconName,
      externalUrl,
      customIconUrl,
    },
    onClick,
  )
  const baseClasses = `
    flex items-center gap-3 py-2.5 md:h-9 md:py-0 rounded-lg transition-colors duration-150
    ${hasTrailingAction ? 'pl-3 pr-12 md:pl-2.5 md:pr-9' : 'px-3 md:px-2.5'}
    ${isCollapsed ? 'md:justify-center' : ''}
    ${className}
  `

  const enabledClasses = isActive
    ? 'bg-selected text-fg'
    : isParentOfCurrent
      ? 'text-fg hover:bg-hover'
      : 'text-fg-label hover:bg-hover hover:text-fg'

  const disabledClasses = 'opacity-50 cursor-not-allowed text-fg-hint'

  // A custom page shows its site favicon; every other item a plain line icon
  // in the row's colour (DESIGN.md: no coloured icon tiles).
  const renderIcon = () =>
    customIconUrl ? (
      <img
        src={customIconUrl}
        alt=""
        className="w-[18px] h-[18px] flex-shrink-0 object-contain"
      />
    ) : (
      <Icon size={18} strokeWidth={1.5} className="flex-shrink-0" />
    )

  const content = (
    <>
      <span className="relative flex flex-shrink-0">
        {renderIcon()}
        {unreadCount && isCollapsed && (
          <UnreadDot pageId={pageId} count={unreadCount} />
        )}
      </span>
      {/* Mobile: always show label, Desktop: respect isCollapsed */}
      <span className="text-sm font-medium md:hidden">{label}</span>
      {!isCollapsed && (
        <span className="text-sm font-medium hidden md:inline flex-1">
          {label}
        </span>
      )}
      {unreadCount && unreadLabel && (
        <UnreadBadge
          pageId={pageId}
          count={unreadCount}
          label={unreadLabel}
          isCollapsed={isCollapsed}
        />
      )}
      {shortcut && !isCollapsed && (
        <KeyboardShortcutBadge
          shortcut={shortcut}
          className="hidden md:inline-flex ml-auto"
        />
      )}
    </>
  )

  if (disabled) {
    return (
      <div
        className={`${baseClasses} ${disabledClasses}`}
        title={isCollapsed ? label : undefined}
      >
        {content}
      </div>
    )
  }

  return (
    <Link
      to={to}
      {...menuTriggerProps}
      data-testid={`sidebar-link-${pageId}`}
      className={`${baseClasses} ${enabledClasses} [-webkit-touch-callout:none]`}
      title={
        isCollapsed && !hideTooltip
          ? [label, unreadLabel].filter(Boolean).join(' · ')
          : undefined
      }
      {...linkHandlers}
    >
      {content}
    </Link>
  )
}
