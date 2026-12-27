import { ChevronLeft, ChevronRight, Monitor, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { useIsPhone } from '~/hooks/useIsPhone'
import { usePathname } from '~/hooks/usePathname'
import { SidebarAccountRow } from './sidebar-account-row'
import { SidebarFeedbackButton } from './sidebar-feedback-button'
import { SidebarHeader } from './sidebar-header'
import { SidebarItem } from './sidebar-item'
import { SidebarResizeHandle } from './sidebar-resize-handle'
import { SidebarSettingsButton } from './sidebar-settings-button'
import { useKeepScroll } from './use-keep-scroll'
import { useScrollbarInPadding } from './use-scrollbar-in-padding'
import { useSidebarCollapsed } from './use-sidebar-collapsed'
import { useSidebarItemClick } from './use-sidebar-item-click'
import { useSidebarMenuItems } from './use-sidebar-menu-items'
import { useSidebarSubmenu } from './use-sidebar-submenu'
import { useSidebarWidth } from './use-sidebar-width'
import { useDrawerFocus } from './useDrawerFocus'
import { useDrawerSwipe } from './useDrawerSwipe'
import { useSidebarPageMenu } from './useSidebarPageMenu'
import { InstallAppItem } from '../../features/app-install/components/InstallAppItem'
import { BackendStatusIndicator } from '../../features/backend-status'
import { useChatUnreadBadge } from '../../features/chat'
import { FeedbackTool } from '../../features/feedback'
import { useKioskSettings } from '../../features/kiosk'
import { MixingSidebarItem } from '../../features/mixing/components/nav/MixingSidebarItem'
import { MixingSidebarSubmenu } from '../../features/mixing/components/nav/MixingSidebarSubmenu'
import { SidebarRecording } from '../../features/mixing/recordings/components/SidebarRecording'
import { AgentWaitingNotice } from '../../features/mixing/terminals/components/AgentWaitingNotice'
import { SidebarMusic } from '../../features/music'
import { NotificationsBell } from '../../features/notifications/components/NotificationsBell'
import { AdminSidebarItem } from '../../features/public-app/components/admin/AdminSidebarItem'
import {
  usePageUnreadCounts,
  useSidebarConfig,
} from '../../features/sidebar-config'
import type {
  CustomPageMenuItem,
  NativeWindowSettings,
} from '../../features/sidebar-config/types'
import { groupSidebarItems } from '../../features/sidebar-config/utils/sidebarGroups'
import { LibraryLoadingIndicator } from '../../features/sync'
import { usePermissions } from '../../provider/permissions-provider'
import { useContextMenu } from '../menu'

interface SidebarProps {
  isMobileMenuOpen?: boolean
  onMobileMenuChange?: (open: boolean) => void
}

export function Sidebar({
  isMobileMenuOpen: externalMobileMenuOpen,
  onMobileMenuChange,
}: SidebarProps = {}) {
  const { isCollapsed, setCollapsed, toggleCollapsed } = useSidebarCollapsed()
  const { width, setWidth, resetWidth } = useSidebarWidth()
  const [isResizing, setIsResizing] = useState(false)
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false)
  const [internalMobileMenuOpen, setInternalMobileMenuOpen] = useState(false)
  const isMobileMenuOpen = externalMobileMenuOpen ?? internalMobileMenuOpen
  const setIsMobileMenuOpen = onMobileMenuChange ?? setInternalMobileMenuOpen
  const pathname = usePathname()
  // Defensive: /screen/* renders fullscreen via app-layout and never
  // mounts the sidebar. If something ever does mount it here (HMR race,
  // a future layout wrapper), this guard keeps the notifications bell and
  // the Feedback button off projector windows.
  const isScreenRoute = pathname.startsWith('/screen/')
  const { t } = useTranslation(['sidebar', 'common'])
  const { hasPermission } = usePermissions()

  // Get sidebar configuration
  const { config } = useSidebarConfig()

  // What each page counts in its title ("(3) WhatsApp"), for its badge,
  // and the messages from the worship team or the control room
  const unreadCounts: Record<string, string | undefined> = {
    ...usePageUnreadCounts(),
    chat: useChatUnreadBadge(),
  }

  // Get native window settings and icon name for an item
  const getItemNativeWindowSettings = useCallback(
    (itemId: string): NativeWindowSettings | undefined => {
      const item = config?.items.find((i) => i.id === itemId)
      return item?.settings?.nativeWindow
    },
    [config],
  )

  const getItemIconName = useCallback(
    (itemId: string): string | undefined => {
      const item = config?.items.find((i) => i.id === itemId)
      if (item?.type === 'custom') {
        return (item as CustomPageMenuItem).iconName
      }
      return undefined
    },
    [config],
  )

  // Get external URL for custom pages (used for native windows)
  const getItemExternalUrl = useCallback(
    (itemId: string): string | undefined => {
      const item = config?.items.find((i) => i.id === itemId)
      if (item?.type === 'custom') {
        return (item as CustomPageMenuItem).url
      }
      return undefined
    },
    [config],
  )

  // Get kiosk settings to determine if kiosk menu item should be visible
  const { data: kioskSettings } = useKioskSettings()

  const menuItems = useSidebarMenuItems()
  const groups = groupSidebarItems(menuItems)
  const mixing = menuItems.find((item) => item.id === 'mixing')
  const mixingViews = useSidebarSubmenu('mixing')
  const listRef = useRef<HTMLDivElement>(null)
  const roomRef = useRef<HTMLDivElement>(null)
  useScrollbarInPadding(listRef)
  useKeepScroll(listRef, roomRef, mixingViews.open)

  // Check if user has permission to view settings
  const canViewSettings = hasPermission('settings.view')

  // Kiosk is shown when kiosk mode is enabled and user has settings permission
  const showKiosk =
    kioskSettings?.enabled === true && hasPermission('settings.view')

  const handleSidebarItemClick = useSidebarItemClick()
  const pageMenu = useContextMenu('sidebar-context-menu')
  const getPageMenu = useSidebarPageMenu()

  // The notifications bell lives in the header, at the right of the name.
  // With it, the notice of an agent waiting on the person, on any page.
  const bell = isScreenRoute ? null : (
    <>
      <NotificationsBell
        onClick={(e) => handleSidebarItemClick('/notifications', e)}
      />
      <AgentWaitingNotice />
    </>
  )

  // Settings, a gear beside the bell.
  const settingsButton = canViewSettings && (
    <SidebarSettingsButton
      menuTriggerProps={pageMenu.triggerProps(() =>
        getPageMenu(
          {
            pageId: 'settings',
            label: t('sidebar:navigation.settings'),
            to: '/settings',
            nativeWindowSettings: getItemNativeWindowSettings('settings'),
          },
          [],
        ),
      )}
      nativeWindowSettings={getItemNativeWindowSettings('settings')}
      onClick={(e) => handleSidebarItemClick('/settings', e)}
    />
  )

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false)
  }, [pathname])

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isMobileMenuOpen])

  // On a phone the menu is a drawer: a swipe from the left edge pulls it
  // open, a swipe back pushes it closed, and it holds the keyboard while open.
  const isPhone = useIsPhone()
  const drawerRef = useRef<HTMLElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const drawer = {
    drawerRef,
    isOpen: isMobileMenuOpen,
    setOpen: setIsMobileMenuOpen,
    enabled: isPhone,
  }
  useDrawerSwipe({ ...drawer, overlayRef })
  useDrawerFocus(drawer)

  return (
    <>
      {/* The phone's overlay: always there, faded in with the drawer (a
          swipe fades it with the finger), tappable only while open. */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        data-testid="sidebar-overlay"
        className={`md:hidden fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          isMobileMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      {/* Sidebar - Desktop always visible, Mobile slide-in */}
      <aside
        ref={drawerRef}
        data-testid="main-sidebar"
        data-collapsed={isCollapsed}
        data-open={isMobileMenuOpen}
        data-resizing={isResizing || undefined}
        // Below an icon of the rail, a tooltip would cover the next one.
        data-tooltip-side={isCollapsed ? 'right' : undefined}
        style={
          width && !isCollapsed
            ? ({ '--sidebar-width': `${width}px` } as React.CSSProperties)
            : undefined
        }
        // Closed on a phone, the drawer is off screen: out of the tab order too.
        inert={isPhone && !isMobileMenuOpen}
        className={`
          fixed md:relative z-50 md:z-auto
          flex flex-col h-full bg-panel border-r border-line
          transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none data-[resizing=true]:transition-none
          w-72 top-0 left-0
          safe-area-top safe-area-left safe-area-bottom
          ${isCollapsed ? 'md:w-20' : width ? 'md:w-(--sidebar-width)' : 'md:w-fit md:min-w-56 md:max-w-72'}
          ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* One header for every size: the name, the notifications bell, and
            on a phone the button that closes the menu. */}
        <SidebarHeader
          isCollapsed={isCollapsed}
          action={
            <>
              <div
                className={`flex shrink-0 ${isCollapsed ? 'md:flex-col' : ''}`}
              >
                {bell}
                {settingsButton}
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="md:hidden flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg transition-colors"
                aria-label={t('sidebar:actions.closeMenu')}
              >
                <X size={20} strokeWidth={1.5} />
              </button>
            </>
          }
        />

        <nav className="flex min-h-0 flex-1 flex-col">
          <div
            ref={listRef}
            data-testid="sidebar-pages"
            className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2 scrollbar-thin [scrollbar-gutter:stable]"
          >
            {groups.map((group, index) => (
              <section
                key={group.id}
                aria-label={t(`sidebar:groups.${group.id}`)}
                className={`flex flex-col gap-0.5 ${index > 0 ? 'mt-2 border-t border-line pt-2' : ''}`}
              >
                {!isCollapsed && (
                  <h2 className="px-3 pt-1 pb-1.5 text-[13px] font-medium text-fg md:px-2.5">
                    {t(`sidebar:groups.${group.id}`)}
                  </h2>
                )}
                {group.items.map((item) => {
                  const itemProps = {
                    menuTriggerProps: pageMenu.triggerProps(() =>
                      getPageMenu(
                        {
                          pageId: item.id,
                          label: item.label,
                          to: item.to,
                          group: item.group,
                          nativeWindowSettings: getItemNativeWindowSettings(
                            item.id,
                          ),
                          iconName: getItemIconName(item.id),
                          externalUrl: getItemExternalUrl(item.id),
                          customIconUrl: item.customIconUrl,
                        },
                        group.items,
                      ),
                    ),
                    pageId: item.id,
                    icon: item.icon,
                    label: item.label,
                    to: item.to,
                    isCollapsed,
                    isActive:
                      pathname === item.to ||
                      pathname.startsWith(`${item.to}/`),
                    className: 'md:flex',
                    onClick: (e: React.MouseEvent<HTMLAnchorElement>) =>
                      handleSidebarItemClick(item.to, e),
                    nativeWindowSettings: getItemNativeWindowSettings(item.id),
                    iconName: getItemIconName(item.id),
                    externalUrl: getItemExternalUrl(item.id),
                    customIconUrl: item.customIconUrl,
                    unreadCount: unreadCounts[item.id],
                  }
                  // Its arrow opens its views, at the end of the list.
                  return item.id === 'mixing' ? (
                    <MixingSidebarItem
                      key={item.id}
                      {...itemProps}
                      submenu={mixingViews}
                    />
                  ) : (
                    <SidebarItem key={item.id} {...itemProps} />
                  )
                })}
              </section>
            ))}
            {mixing && (
              <MixingSidebarSubmenu
                submenu={mixingViews}
                isUnderItsPage={mixing === groups.at(-1)?.items.at(-1)}
                isCollapsed={isCollapsed}
                onNavigate={() => {
                  handleSidebarItemClick(mixing.to)
                  setIsMobileMenuOpen(false)
                }}
              />
            )}
            <div ref={roomRef} aria-hidden="true" className="shrink-0" />
          </div>

          {/* Under the pages: rows that show only now and then (kiosk, sync,
              install, admin), then Feedback. */}
          <div className="mx-2 shrink-0 space-y-0.5 border-t border-line py-2 empty:hidden">
            {showKiosk && (
              <SidebarItem
                pageId="kiosk"
                icon={Monitor}
                label={t('sidebar:navigation.kiosk')}
                to="/kiosk"
                isCollapsed={isCollapsed}
                isActive={false}
                className="md:flex"
                onClick={(e) => handleSidebarItemClick('/kiosk', e)}
                nativeWindowSettings={getItemNativeWindowSettings('kiosk')}
              />
            )}
            {/* Only while the backend doesn't answer: changes not synced */}
            <BackendStatusIndicator isCollapsed={isCollapsed} />
            {/* Only while the database still fills in (a browser's first sync) */}
            <LibraryLoadingIndicator isCollapsed={isCollapsed} />
            {/* The web app: install the desktop app or the web app */}
            {isWebApp && <InstallAppItem isCollapsed={isCollapsed} />}
            {/* Church Hub's admin page: the web app's super admins only */}
            {isWebApp && (
              <AdminSidebarItem
                isCollapsed={isCollapsed}
                isActive={pathname.startsWith('/admin')}
                onClick={(e) => handleSidebarItemClick('/admin', e)}
              />
            )}
            {!isScreenRoute && (
              <SidebarFeedbackButton
                isCollapsed={isCollapsed}
                onClick={() => {
                  // The picture is of the page, not of a phone's open menu.
                  setIsMobileMenuOpen(false)
                  setIsFeedbackOpen(true)
                }}
              />
            )}
          </div>
        </nav>

        {/* The recording playing through the mixer, its own section */}
        <SidebarRecording
          isCollapsed={isCollapsed}
          onNavigate={() => setIsMobileMenuOpen(false)}
        />

        {/* The music on the church computer, its own section, while a
            track is loaded */}
        <SidebarMusic isCollapsed={isCollapsed} />

        {/* Who is signed in, its own section */}
        <div
          data-testid="sidebar-account-section"
          className="shrink-0 border-t border-line p-2"
        >
          <SidebarAccountRow isCollapsed={isCollapsed} />
        </div>

        {/* Desktop-only collapse button: on a phone the drawer's list (its
            Install and account rows last) gets the room. */}
        <div className="hidden md:block p-2 border-t border-line">
          <button
            onClick={toggleCollapsed}
            data-testid="sidebar-collapse-toggle"
            className={`flex w-full h-9 items-center gap-3 px-2.5 rounded-lg
              text-fg-label hover:bg-hover hover:text-fg
              transition-colors ${isCollapsed ? 'justify-center' : ''}`}
            aria-label={
              isCollapsed
                ? t('sidebar:actions.expand')
                : t('sidebar:actions.collapseSidebar')
            }
          >
            {isCollapsed ? (
              <ChevronRight
                size={18}
                strokeWidth={1.5}
                className="flex-shrink-0"
              />
            ) : (
              <>
                <ChevronLeft
                  size={18}
                  strokeWidth={1.5}
                  className="flex-shrink-0"
                />
                <span className="text-sm font-medium">
                  {t('sidebar:actions.collapse')}
                </span>
              </>
            )}
          </button>
        </div>
        <SidebarResizeHandle
          sidebarRef={drawerRef}
          isCollapsed={isCollapsed}
          width={width}
          onResize={setWidth}
          onCollapsedChange={setCollapsed}
          onReset={() => {
            resetWidth()
            setCollapsed(false)
          }}
          onDraggingChange={setIsResizing}
        />
      </aside>
      {pageMenu.element}
      {isFeedbackOpen && (
        <FeedbackTool onClose={() => setIsFeedbackOpen(false)} />
      )}
    </>
  )
}
