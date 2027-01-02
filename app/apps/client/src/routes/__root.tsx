import {
  createRootRoute,
  Outlet,
  retainSearchParams,
  useNavigate,
} from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { memo, useEffect } from 'react'

import { isTauri } from '~/config'
import { AfterUpdateHost } from '~/features/after-update'
import { UsageDataPrompt } from '~/features/analytics'
import { MobileConnectionGuard } from '~/features/api-url-config'
import { isStandalonePage } from '~/features/app-links/service/isStandalonePage'
import { PcAwayNotice, PcGoneNotice } from '~/features/app-runtime'
import { LoginGate, LoginPairingPrompt } from '~/features/auth'
import { ServerTabAsleepNotice } from '~/features/browser-server/components/ServerTabAsleepNotice'
import { CloudChatSync } from '~/features/chat-cloud'
import { ChatKeySync } from '~/features/chat-keys'
import { DataNoticeBanner } from '~/features/data-notice'
import { DemoMusicSound } from '~/features/demo/components/DemoMusicSound'
import { HistoryNavigationManager } from '~/features/history-navigation'
import { KeptPages } from '~/features/kept-pages'
import {
  GlobalAppShortcutManager,
  KeyboardNavigationProvider,
  MIDISettingsProvider,
  ShortcutRecordingProvider,
} from '~/features/keyboard-shortcuts'
import {
  KioskFullscreenManager,
  KioskScreenDimManager,
  KioskWakeLockManager,
} from '~/features/kiosk'
import { isSignalPage } from '~/features/mixing/signal/isSignalPage'
import { MixerRemovalHost } from '~/features/mixing/undo-question'
import { OnboardingGate } from '~/features/onboarding'
import { SocketFollowsSignIn } from '~/features/presentation/components'
import { WebSocketProvider } from '~/features/presentation/context'
import {
  useAutoOpenScreens,
  useCloseScreensOnHide,
  useFollowDisplays,
  useReopenScreensOnPresentation,
} from '~/features/presentation/hooks'
import { QuickScreenEditHost } from '~/features/presentation/quick-screen-edit'
import { ScreenShareProvider } from '~/features/presentation/screen-share'
import { ProgramProposalsHost } from '~/features/program-proposals'
import { ProposalsHost } from '~/features/proposals'
import { ServerChangedNotice } from '~/features/server-identity'
import { PcOnlyPageGate } from '~/features/sidebar-config/components/PcOnlyPageGate'
import {
  useAutoOpenPageWindows,
  useReopenWindowsLeftOpen,
} from '~/features/sidebar-config/hooks'
import { FileDropZoneProvider } from '~/features/song-import'
import { SongDragGhost } from '~/features/songs/components/SongDragGhost'
import { usePathname } from '~/hooks/usePathname'
import { useSharedStorage } from '~/hooks/useSharedStorage'
import { AppearanceFollowsUser } from '~/provider/AppearanceFollowsUser'
import { I18nProvider } from '~/provider/i18n-provider'
import { PermissionsProvider } from '~/provider/permissions-provider'
import { QueryClientProvider } from '~/provider/QueryClientProvider'
import { ThemeProvider } from '~/provider/theme-provider'
import { AppLayout } from '~/ui/layout/app-layout'
import { ToastProvider } from '~/ui/toast'

// Initialize i18n
import '~/i18n/config'

export const Route = createRootRoute({
  component: RootComponent,
  // A page in a window of its own stays without the sidebar wherever it goes
  // (Settings opens its last section at once).
  search: {
    middlewares: [retainSearchParams<Record<string, unknown>>(['standalone'])],
  },
})

const isDev = import.meta.env.DEV

/**
 * Component that handles auto-opening screens
 * Must be inside QueryClientProvider to use hooks
 */
function AutoOpenScreens() {
  useAutoOpenScreens()
  return null
}

/**
 * Re-opens active screen windows the user manually closed when the next
 * presentation event arrives. Must be inside WebSocketProvider so it can
 * observe presentationState updates.
 */
function AutoReopenScreensOnPresentation() {
  useReopenScreensOnPresentation()
  return null
}

/**
 * Closes Tauri windows for screens without keepVisibleOnEscape whenever the
 * presentation becomes hidden (Escape, hide button, MIDI shortcut, etc.).
 */
function AutoCloseScreensOnHide() {
  useCloseScreensOnHide()
  return null
}

/** Keeps the open screens on their displays as those come and go. */
function ScreensFollowDisplays() {
  useFollowDisplays()
  return null
}

/**
 * Component that handles auto-opening page windows, and what all of the
 * app's windows remember together
 * Must be inside QueryClientProvider to use hooks
 */
function AutoOpenPageWindows() {
  useSharedStorage()
  useAutoOpenPageWindows()
  useReopenWindowsLeftOpen()
  return null
}

/**
 * Component that listens for sidebar navigation events from MIDI shortcuts
 * Only active in Tauri desktop window
 */
function SidebarNavigationListener() {
  const navigate = useNavigate()

  useEffect(() => {
    // Only listen in Tauri desktop context
    if (!isTauri()) return

    function handleSidebarNavigation(
      event: CustomEvent<{ route: string; focusSearch: boolean }>,
    ) {
      const { route, focusSearch } = event.detail
      navigate({
        to: route,
        search: focusSearch ? { focus: true } : undefined,
      })
    }

    window.addEventListener(
      'sidebar-navigation',
      handleSidebarNavigation as EventListener,
    )

    return () => {
      window.removeEventListener(
        'sidebar-navigation',
        handleSidebarNavigation as EventListener,
      )
    }
  }, [navigate])

  return null
}

/**
 * Minimal layout for screen routes (display windows)
 * Only includes essential providers for rendering
 */
function ScreenLayout() {
  return (
    <ThemeProvider>
      <QueryClientProvider>
        <WebSocketProvider>
          <KioskWakeLockManager />
          <KioskFullscreenManager />
          <KioskScreenDimManager />
          {/* What a screen says itself (its QR code's line) is in the app's language */}
          <I18nProvider>
            <Outlet />
          </I18nProvider>
        </WebSocketProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}

/**
 * Full layout for main app routes. Drawn once: what in it follows the address
 * does so itself, so a page change draws the page, not the whole app.
 */
const MainLayout = memo(function MainLayout() {
  return (
    <ThemeProvider>
      <QueryClientProvider>
        <WebSocketProvider>
          <KioskWakeLockManager />
          <KioskFullscreenManager />
          <KioskScreenDimManager />
          <PermissionsProvider>
            <MobileConnectionGuard>
              <I18nProvider>
                <AppearanceFollowsUser />
                <ToastProvider>
                  <ServerChangedNotice />
                  <SocketFollowsSignIn />
                  <ServerTabAsleepNotice />
                  <PcGoneNotice />
                  <PcAwayNotice />
                  <LoginPairingPrompt />
                  <LoginGate>
                    <ScreenShareProvider>
                      <KeyboardNavigationProvider>
                        <MIDISettingsProvider>
                          <ShortcutRecordingProvider>
                            <FileDropZoneProvider>
                              {/* Follows the cursor while a song is dragged
                                  onto Marcaje / Programe. Global because the
                                  drag crosses subtrees. */}
                              <SongDragGhost />
                              <AutoOpenScreens />
                              <AutoReopenScreensOnPresentation />
                              <AutoCloseScreensOnHide />
                              <ScreensFollowDisplays />
                              <AutoOpenPageWindows />
                              <SidebarNavigationListener />
                              <GlobalAppShortcutManager />
                              <HistoryNavigationManager />
                              <DemoMusicSound />
                              <ChatKeySync />
                              <CloudChatSync />
                              <OnboardingGate>
                                <AppLayout>
                                  <KeptPages>
                                    <PcOnlyPageGate>
                                      <Outlet />
                                    </PcOnlyPageGate>
                                  </KeptPages>
                                </AppLayout>
                                <UsageDataPrompt />
                                <AfterUpdateHost />
                                <DataNoticeBanner />
                                <ProposalsHost />
                                <ProgramProposalsHost />
                                <MixerRemovalHost />
                                <QuickScreenEditHost />
                              </OnboardingGate>
                            </FileDropZoneProvider>
                          </ShortcutRecordingProvider>
                        </MIDISettingsProvider>
                      </KeyboardNavigationProvider>
                    </ScreenShareProvider>
                  </LoginGate>
                  {isDev ? (
                    <TanStackRouterDevtools position="bottom-right" />
                  ) : null}
                </ToastProvider>
              </I18nProvider>
            </MobileConnectionGuard>
          </PermissionsProvider>
        </WebSocketProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
})

function RootComponent() {
  const pathname = usePathname()

  // A monitor badge is a plate with a number on it, up for three seconds.
  // It reads nothing and talks to nobody, so it gets no providers at all.
  if (pathname.startsWith('/monitor-badge/')) {
    return <Outlet />
  }

  // The phone test-signal page: whoever holds the phone at the mics opens
  // its link with no sign-in; it talks only to its own session.
  if (isSignalPage(pathname)) {
    return <Outlet />
  }

  // A shared song or screen opened from its link in the phone app: the web
  // app's page as it is, with no church computer behind it.
  if (isStandalonePage(pathname)) {
    return <Outlet />
  }

  // Use minimal layout for screen routes (display windows)
  if (pathname.startsWith('/screen/')) {
    return <ScreenLayout />
  }

  return <MainLayout />
}
