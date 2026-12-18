import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

import type { NativeWindowSettings } from '~/features/sidebar-config/types'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { createLogger } from '~/utils/logger'
import { canOpenPageWindows } from './canOpenPageWindows'
import { openPageElsewhere, type SidebarPageTarget } from './openPageElsewhere'
import { UnreadBadge } from './unread-badge'
import { UnreadDot } from './unread-dot'
import { useUnreadLabel } from './use-unread-label'
import { useOpenPageInWindow } from './useOpenPageInWindow'
import { AttentionDot } from '../attention-dot'

const logger = createLogger('app:sidebar')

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
  /** What waits for the person there ("Claude Code is asking you"): a blue dot on its icon. */
  attention?: string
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
  attention,
}: SidebarItemProps) {
  const unreadLabel = useUnreadLabel(unreadCount)
  const openInWindow = useOpenPageInWindow()
  const target: SidebarPageTarget = {
    pageId,
    label,
    to,
    nativeWindowSettings,
    iconName,
    externalUrl,
    customIconUrl,
  }
  /**
   * Handle middle-click to open page in native window or new tab
   * Prevents default behavior and stops propagation to avoid navigation
   */
  const handleAuxClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Only handle middle button (button === 1)
    if (e.button !== 1) return

    logger.debug(`Middle-click on ${pageId}, preventing navigation`)
    e.preventDefault()
    e.stopPropagation()
    openPageElsewhere(target)
  }

  /**
   * Handle mousedown to prevent middle-click from triggering navigation
   */
  const handleMouseDown = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Prevent middle-click from triggering any default link behavior
    if (e.button === 1) {
      logger.debug(`Middle mousedown on ${pageId}, preventing default`)
      e.preventDefault()
      e.stopPropagation()
    }
  }

  /**
   * Handle mouseup to prevent middle-click from triggering navigation
   */
  const handleMouseUp = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Prevent middle-click from triggering any default link behavior
    if (e.button === 1) {
      logger.debug(`Middle mouseup on ${pageId}, preventing default`)
      e.preventDefault()
      e.stopPropagation()
    }
  }

  /**
   * Handle click - only process left-click, ignore middle-click. A page set
   * to always open in a new window opens (or focuses) it instead of navigating.
   */
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Middle-click should not trigger onClick navigation
    if (e.button === 1) {
      logger.debug(`Middle-click in onClick on ${pageId}, blocking`)
      e.preventDefault()
      e.stopPropagation()
      return
    }

    if (nativeWindowSettings?.forceNativeWindow && canOpenPageWindows()) {
      logger.debug(`${pageId} always opens in a new window`)
      e.preventDefault()
      e.stopPropagation()
      void openInWindow(target)
      return
    }

    // Call parent's onClick handler for left-click
    onClick?.(e)
  }
  const baseClasses = `
    flex items-center gap-3 px-3 py-2.5 md:h-9 md:py-0 md:px-2.5 rounded-lg transition-colors duration-150
    ${isCollapsed ? 'md:justify-center' : ''}
    ${className}
  `

  const enabledClasses = isActive
    ? 'bg-selected text-fg'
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
        {unreadCount && isCollapsed && <UnreadDot pageId={pageId} />}
        {attention && !unreadCount && (
          <AttentionDot
            testId={`sidebar-attention-${pageId}`}
            className="-top-0.5 -right-0.5"
          />
        )}
      </span>
      {attention && <span className="sr-only">{attention}</span>}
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
        isCollapsed
          ? [label, unreadLabel, attention].filter(Boolean).join(' · ')
          : undefined
      }
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onAuxClick={handleAuxClick}
    >
      {content}
    </Link>
  )
}
