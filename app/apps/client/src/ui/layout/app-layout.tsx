import { useLocation } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { ChatNotifier } from '~/features/chat'
import { MusicBar } from '~/features/music'
import { useWarmPagesWhenIdle } from '~/features/navigation'
import { PhoneDemoBar } from '~/features/phone-start'
import {
  LiveProgramContext,
  MobileLiveStrip,
  useAutoClearHighlights,
  useKeyboardShortcuts,
  WebSocketDebugPanel,
} from '~/features/presentation'
import { useLiveProgramNavigation } from '~/features/schedules'
import { useSidebarConfig } from '~/features/sidebar-config'
import { WebviewRouteManager } from '~/features/sidebar-config/components/WebviewRouteManager'
import { useDebugMode } from '~/hooks/useDebugMode'
import { useIsPhone } from '~/hooks/useIsPhone'
import { useIsStandalone } from '~/hooks/useIsStandalone'
import { followKeyboard } from './follow-keyboard'
import { lockPageScroll } from './lock-page-scroll'
import { MobileTabBar } from './mobile-tab-bar'
import { PhoneBottomBarSlotContext } from './phone-bottom-bar'
import { PhoneMenuContext } from './phone-menu-button'
import { PhoneTopBar, PhoneTopBarSlotContext } from './phone-top-bar'
import { PhoneTopBarSlot } from './phone-top-bar-slot'
import { Sidebar } from '../sidebar/sidebar'

interface AppLayoutProps {
  children: React.ReactNode
}

/**
 * Hides a part of a phone's bottom stack while a message input
 * (`data-message-input`) holds the focus, so the keyboard and the message
 * get the room; it comes back on blur.
 */
const TYPING_HIDES = 'group-has-[[data-message-input]:focus-within]/main:hidden'

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation()
  const { isDebugMode } = useDebugMode()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [phoneBottomBarSlot, setPhoneBottomBarSlot] =
    useState<HTMLElement | null>(null)
  const [phoneTopBarSlot, setPhoneTopBarSlot] = useState<HTMLElement | null>(
    null,
  )
  // Tailwind's `md`: the top bar, tab bar and live strip are a phone's, so a
  // larger window leaves them out of the page instead of only hiding them.
  const isPhone = useIsPhone()
  // Its pages (the sidebar, a phone's tabs) still unknown: the loading page
  // stays over it (hideLoadingScreen), so no tab or row slides into place.
  const { isLoading: pagesLoading } = useSidebarConfig()

  // A native page window: no sidebar
  const isStandalone = useIsStandalone()

  // Enable global keyboard shortcuts for presentation navigation. Pages with
  // no running order of their own still walk a live program.
  const liveProgram = useLiveProgramNavigation()
  useKeyboardShortcuts({ liveProgram })

  // Auto-clear highlights when slide changes (works globally)
  useAutoClearHighlights()

  // Every sidebar page opens whole in its first frame.
  useWarmPagesWhenIdle()

  // The menu button in a page's top bar opens the phone's menu drawer. The
  // tab bar has no "More": while the page draws no bar (it loads, or it is
  // refused) the layout does, so the menu is never out of reach.
  const [topBars, setTopBars] = useState(0)
  const onBarMount = useCallback(() => {
    setTopBars((count) => count + 1)
    return () => setTopBars((count) => count - 1)
  }, [])
  const phoneMenu = useMemo(
    () => ({
      isOpen: isMobileMenuOpen,
      open: () => setIsMobileMenuOpen(true),
      onBarMount,
    }),
    [isMobileMenuOpen, onBarMount],
  )

  // The window ends above a phone's on-screen keyboard (.app-shell).
  useEffect(followKeyboard, [])
  // Only the app's own areas scroll while it shows.
  useEffect(lockPageScroll, [])

  // Full-screen mode for screen/display windows
  if (location.pathname.startsWith('/screen/')) {
    return <>{children}</>
  }

  // Standalone mode - hide sidebar for native page windows
  if (isStandalone) {
    return (
      <div className="app-shell flex overflow-hidden bg-app">
        <main className="flex-1 flex flex-col min-h-0 min-w-0 bg-app safe-area-right safe-area-bottom overflow-hidden">
          <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain bg-app p-3 sm:p-4 md:p-6">
            {children}
          </div>
        </main>
        {isDebugMode && <WebSocketDebugPanel />}
      </div>
    )
  }

  return (
    <div
      className="app-shell flex overflow-hidden bg-app"
      data-app-pending={pagesLoading || undefined}
    >
      <WebviewRouteManager />
      <ChatNotifier />
      <Sidebar
        isMobileMenuOpen={isMobileMenuOpen}
        onMobileMenuChange={setIsMobileMenuOpen}
      />
      {/* The status bar and the home indicator stay clear of the page: the
          top above its scrolling area (on a phone the top bar paints behind
          the status bar), so a header stuck to that area's top sits under
          the status bar, not behind it; the bottom under the phone's bars
          (they paint behind the home indicator), else here. */}
      <main
        className={`group/main flex-1 flex flex-col min-h-0 min-w-0 bg-app safe-area-right max-md:pl-[env(safe-area-inset-left,0px)] lg:pb-(--bottom-inset) overflow-hidden ${isPhone ? '' : 'safe-area-top'}`}
      >
        {isPhone && <PhoneTopBarSlot ref={setPhoneTopBarSlot} />}
        <div
          data-page-scroll
          className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain flex flex-col bg-app"
        >
          <PhoneDemoBar />
          {/* The top padding is deliberately tighter than the sides: in the
              desktop window the OS title bar already sits above this, so a
              full p-6 up top reads as dead space before the page title.
              data-page-area: a custom page's webview is placed over it.
              A page marked data-fits-page fits the screen on a phone too,
              scrolling inside itself rather than the whole area. */}
          <div
            data-page-area
            className="p-3 pt-3 sm:p-4 sm:pt-3 md:p-6 md:pt-3 flex-1 lg:min-h-0 has-[[data-fits-page]]:min-h-0"
          >
            <PhoneMenuContext.Provider value={phoneMenu}>
              <PhoneTopBarSlotContext.Provider
                value={isPhone ? phoneTopBarSlot : undefined}
              >
                {topBars === 0 && <PhoneTopBar standalone />}
                <PhoneBottomBarSlotContext.Provider value={phoneBottomBarSlot}>
                  <LiveProgramContext.Provider value={liveProgram}>
                    {children}
                  </LiveProgramContext.Provider>
                </PhoneBottomBarSlotContext.Provider>
              </PhoneTopBarSlotContext.Provider>
            </PhoneMenuContext.Provider>
          </div>
        </div>
        {/* A phone's music playing, on top of the bottom stack: the music
            bar, then a page's own controls, the live strip and the tab bar.
            A wider screen shows it in the sidebar only. */}
        <MusicBar />
        {/* Phones: the tab bar and what is live, or the page's own controls
            when it has a PhoneBottomBar (they stand in for the live strip,
            and for the tab bar too unless the bar keeps it). A page keeps its
            phone layout, and so its bar, up to `lg`; the tab bar gives way to
            the sidebar from `md`. */}
        <div className="group lg:hidden shrink-0 pb-(--bottom-inset) has-[[data-testid=mobile-tab-bar],[data-phone-bottom-bar]]:bg-panel">
          {/* While a message is typed or the on-screen keyboard shows
              (followKeyboard), the page's controls, the live strip and the
              tab bar step aside for it. */}
          <div
            ref={setPhoneBottomBarSlot}
            className={`${TYPING_HIDES} [:root[data-keyboard-open]_&]:hidden`}
          />
          {isPhone && (
            <div className="group-has-[[data-replaces-tab-bar]]:hidden [:root[data-keyboard-open]_&]:hidden">
              <div
                className={`group-has-[[data-phone-bottom-bar]]:hidden ${TYPING_HIDES}`}
              >
                <MobileLiveStrip liveProgram={liveProgram} />
              </div>
              <MobileTabBar />
            </div>
          )}
        </div>
      </main>
      {isDebugMode && <WebSocketDebugPanel />}
    </div>
  )
}
