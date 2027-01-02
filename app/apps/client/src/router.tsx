import { createRouter, RouterProvider } from '@tanstack/react-router'
import React from 'react'
import './styles.css'
import './features/presentation/utils/bundledFonts'

import { isStandalonePage } from './features/app-links/service/isStandalonePage'
import { listenForAppLinks } from './features/app-links/service/listenForAppLinks'
import { startAppOn } from './features/app-links/service/startAppOn'
import { takeLaunchAddress } from './features/app-links/service/takeLaunchAddress'
import { connectBehindApp } from './features/app-runtime/service/connectBehindApp'
import { restorePlace } from './features/app-runtime/service/keepPlace'
import { parseGuestChatUrl } from './features/chat/guest/service/chatLinkUrl'
import { takeChatKeysOfPage } from './features/chat-keys/service/takeChatKeysOfPage'
import { demoHistory } from './features/demo'
import { comeThroughDirectLink } from './features/direct-link'
import {
  isPairingLink,
  openPairingLink,
} from './features/direct-link/service/openPairingLink'
import { keepSearchBehind } from './features/history-navigation/service/keepSearchBehind'
import { followPageTrail } from './features/history-navigation/service/pageTrail'
import { isSignalPage } from './features/mixing/signal/isSignalPage'
import { getLeftChurchIds } from './features/public-app/service/churchBinding'
import { markAfterPaint } from './features/public-app/utils/markAfterPaint'
import {
  mayOpenBeforeComputer,
  openKnownComputer,
  reachComputer,
  useTunnel,
  waitBeforeRetry,
} from './features/remote-access'
import { appStartAllowed } from './features/startup/appStartGate'
import { initPostHog } from './posthog'
import { apiFetch } from './utils/apiFetch'
import { appBasepath } from './utils/appBasepath'

// The chat keys a pairing link brought, out of the address before anything
// reads or logs it.
takeChatKeysOfPage()

// A page from the church computer's open address goes on through the direct
// link: nothing asks the computer anything before.
const connected = appStartAllowed().then(comeThroughDirectLink)

// PostHog as early as the app starts, for error tracking; it asks the server
// for consent, so not before the page reached it (appStartGate, above).
void connected.then(initPostHog, initPostHog)

// Initialize global error handlers for unhandled errors and rejections
import { captureError, initGlobalErrorHandlers } from './utils/error-handler'

try {
  initGlobalErrorHandlers()
} catch {
  // Silently fail if error handlers can't be initialized (e.g., SSR)
}

import { keepMediaVolume } from '~/utils/keepMediaVolume'
import {
  getApiUrl,
  isMobile,
  isPhoneDemo,
  needsApiUrlConfiguration,
} from './config'
import { followRoute, trackPageView } from './features/analytics'
import { withPostHog } from './features/analytics/services/postHogClient'
import {
  hideConnectingActions,
  rememberPhoneAccount,
  showConnectingActions,
} from './features/phone-accounts'
import { churchOfDevice } from './features/phone-join/service/churchOfDevice'
import { findJoinedChurch } from './features/phone-join/service/findJoinedChurch'
import { joinedDevice } from './features/phone-join/service/joinedDevice'
import { signInJoinedPhone } from './features/phone-join/service/signInJoinedPhone'
import { PhoneStart } from './features/phone-start'
import { getCurrentPlatform } from './features/presentation/utils/platform'
import { signInWithScreenLink } from './features/screen-links/service/signInWithScreenLink'
import {
  hideLoadingScreen,
  setLoadingError,
  updateLoadingMessage,
} from './features/startup/loadingScreen'
import { isAppMounted, mountApp } from './features/startup/mountedApp'
import {
  pollServerHealth,
  type StartupResult,
} from './features/startup/pollServerHealth'
import { startupLang, startupText } from './features/startup/startupText'
import { i18nReady } from './i18n/config'
import { recallUser } from './provider/rememberedUser'
import { routeTree } from './routeTree.gen'
import DefaultCatchBoundary from './ui/DefaultCatchBoundary'
import { ErrorBoundary } from './ui/error-boundary'
import NotFound from './ui/NotFound'
import { installTooltips } from './ui/tooltip'
import { captureActivity } from './utils/activity-logger'
import { getServerConfig, restartServer } from './utils/tauri-commands'
import { timeJoinStep } from './utils/timeJoinStep'

export const router = createRouter({
  routeTree,
  // The build's base, or the web app's church address (`/<slug>`).
  basepath: appBasepath(),
  // Every demo (the landing's, the phone's) moves between pages in memory,
  // from Songs (features/demo).
  history: demoHistory(),
  defaultPreload: 'intent',
  // Pages' loaders only warm React Query's cache, which decides what is
  // fresh: the router keeps no preloaded result of its own.
  defaultPreloadStaleTime: 0,
  // No page has a loading screen, so none has to stay up for half a second
  // (the router's default): it only held back a page opened again while it
  // still loaded, a song from the Songs tab right after the app starts.
  defaultPendingMinMs: 0,
  // Catch + report render errors thrown inside route components.
  defaultErrorComponent: DefaultCatchBoundary,
  // A mistyped or old address says so in the app's language, with a way out.
  defaultNotFoundComponent: NotFound,
})

followPageTrail(router)
followRoute(() => router.state.matches.at(-1)?.routeId)
keepSearchBehind(router)

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Record navigation so the activity log shows which pages/options the operator
// opened — a breadcrumb trail that makes errors far easier to interpret.
// Best-effort: never let logging break navigation.
try {
  router.subscribe('onResolved', (event) => {
    const path = event.toLocation?.pathname
    if (path) captureActivity('navigate', { source: 'router', path })
    trackPageView(event.pathChanged)
  })
} catch {
  // Non-fatal — navigation logging is best-effort.
}

// The first route on screen is the app's content (docs/web-app-boot-measurements.md).
const stopMarkingContent = router.subscribe('onRendered', () => {
  stopMarkingContent()
  markAfterPaint('content')
})

// Check if we're running in Tauri context
const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

// Startup timing
const clientStartTime = performance.now()
const logClientTiming = (label: string) => {
  // biome-ignore lint/suspicious/noConsole: startup timing logging
  console.log(
    `[client-startup] ${label}: ${(performance.now() - clientStartTime).toFixed(1)}ms`,
  )
}

logClientTiming('script_loaded')

// Log time since HTML loaded (shows Vite module transformation time)
if (typeof window !== 'undefined' && window.__htmlLoadTime) {
  const moduleLoadTime = performance.now() - window.__htmlLoadTime
  // biome-ignore lint/suspicious/noConsole: startup timing logging
  console.log(
    `[client-startup] module_executed (time since HTML): ${moduleLoadTime.toFixed(1)}ms`,
  )
}

// Check Tauri context early
const isTauriCheck =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
logClientTiming(`tauri_check (isTauri=${isTauriCheck})`)

/**
 * Report a startup failure to PostHog (a filterable `startup_failed` event plus
 * a captured exception) and the console/log. This is how a maintainer learns
 * that a release wedges on boot in the field — the old code only logged to a
 * console nobody sees.
 *
 * The raw `lastError` (which can be the dropped-by-default "Failed to fetch")
 * is kept in event properties, never in the exception message, so the report
 * isn't silently filtered out.
 */
function reportStartupFailure(
  result: Exclude<StartupResult, { status: 'ready' }>,
  scope: 'desktop' | 'remote',
): void {
  const diagnostics: Record<string, unknown> = {
    source: 'startup',
    scope,
    status: result.status,
    total_wait_ms: result.totalWaitMs,
    attempts: result.attempts,
    app_version: window.__appVersion,
    env_mode: window.__envMode,
    language: startupLang,
    platform: navigator.platform,
    user_agent: navigator.userAgent,
  }

  let message: string
  if (result.status === 'boot_failed') {
    diagnostics.boot_phase = result.phase
    diagnostics.boot_message = result.message
    message = `Startup failed: server boot wedged during "${result.phase}"`
  } else {
    diagnostics.last_error = result.lastError
    diagnostics.ever_reachable = result.everReachable
    message = `Startup failed: server unreachable after ${Math.round(
      result.totalWaitMs / 1000,
    )}s`
  }

  captureError(new Error(message), {
    source: 'startup',
    component: 'router',
    ...diagnostics,
  })
  withPostHog((posthog) => posthog.capture('startup_failed', diagnostics))
}

// App wrapper that handles mobile API URL configuration
function App() {
  const [needsSetup, setNeedsSetup] = React.useState(
    // A shared song or screen opens without the computer, paired or not.
    needsApiUrlConfiguration() && !isStandalonePage(window.location.pathname),
  )
  React.useEffect(() => markAfterPaint('shell-painted'), [])

  if (needsSetup) {
    return (
      <ErrorBoundary>
        <PhoneStart
          onComplete={() => {
            setNeedsSetup(false)
            // Reload to reinitialize with the new API URL
            window.location.reload()
          }}
        />
      </ErrorBoundary>
    )
  }

  // ErrorBoundary is the outermost safety net — it catches render crashes the
  // router's defaultErrorComponent can't (e.g. failures in providers/layout).
  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  )
}

/** Mount React once the server is ready (idempotent). */
function mountReact() {
  if (isAppMounted()) return
  logClientTiming('before_react_mount')
  installTooltips()
  mountApp(<App />)
  logClientTiming('react_render_called')
}

/** The code of the page the app opens on (each route's own chunk). */
function firstPageCode(): (Promise<void> | undefined)[] {
  return router
    .matchRoutes(router.state.location)
    .map(({ routeId }) =>
      router.loadRouteChunk(router.looseRoutesById[routeId]),
    )
}

/**
 * The app, once the shell's texts are in, the first page's code loading
 * beside them; the loading screen until then. A page's code that failed
 * here fails again in the router's own load, which shows its error.
 */
async function showApp(
  pageCode = Promise.allSettled(firstPageCode()),
  { atOnce = false } = {},
) {
  await Promise.all([i18nReady, pageCode])
  hideConnectingActions()
  hideLoadingScreen({ atOnce })
  mountReact()
}

const retryDelayMs = isTauriCheck ? 250 : 500

/** Desktop: true once the bundled server failed to start or has exited. */
async function isServerStopped(): Promise<boolean> {
  try {
    return (await getServerConfig()).serverStopped === true
  } catch {
    return false
  }
}

/** Shows a failed start with the one action that moves forward. */
function showStartupFailure(
  result: Exclude<StartupResult, { status: 'ready' }>,
  onRetry: () => void,
): void {
  if (result.status === 'stopped') {
    setLoadingError(
      startupText('errorServerStopped'),
      startupText('restartHint'),
      {
        label: startupText('restart'),
        onClick: () => {
          updateLoadingMessage(startupText('starting'))
          restartServer()
            .catch((error) =>
              captureError(error, { source: 'startup', component: 'router' }),
            )
            .finally(onRetry)
        },
      },
    )
    return
  }
  const title =
    result.status === 'boot_failed'
      ? startupText('errorBootFailed')
      : startupText('errorUnreachable')
  const detail = result.status === 'boot_failed' ? result.message : undefined
  setLoadingError(
    title,
    startupText('retryHint'),
    { label: startupText('retry'), onClick: onRetry },
    detail,
  )
}

/**
 * Desktop startup: the window is up at once; follow the local server's start
 * on the loading page, then mount the app, or show an actionable, reported
 * error. Re-entrant so the error's button can re-run it.
 */
async function runDesktopStartup(): Promise<void> {
  updateLoadingMessage(startupText('starting'))
  logClientTiming('before_getServerConfig')
  const serverConfig = await getServerConfig()
  logClientTiming('after_getServerConfig')
  if (serverConfig) {
    window.__serverConfig = { serverPort: serverConfig.serverPort }
  }

  const apiUrl = getApiUrl() as string
  logClientTiming('before_pollServerHealth')
  const result = await pollServerHealth(apiUrl, {
    fetchFn: apiFetch,
    retryDelayMs,
    isServerStopped,
  })
  logClientTiming('after_pollServerHealth')

  if (result.status === 'ready') {
    await showApp()
    logClientTiming('loading_screen_hidden')
    return
  }

  reportStartupFailure(result, 'desktop')
  showStartupFailure(result, () => void runDesktopStartup())
}

/** A phone says this soon that the church computer can't be reached… */
const PHONE_UNREACHABLE_BUDGET_MS = 15_000
/** …and tries again this often until it can (not while in the background). */
const PHONE_RETRY_MS = 10_000
let phoneFailureReported = false

/**
 * Mobile startup: connect to the configured remote server (or show the setup
 * screen when none is configured yet).
 */
async function runMobileStartup(): Promise<void> {
  logClientTiming('mobile_mode')
  // What an account signed out of left here goes now.
  if (getLeftChurchIds().length > 0) {
    void import('./features/public-app/service/forgetLeftChurches').then(
      ({ forgetLeftChurches }) => forgetLeftChurches(),
    )
  }
  // The demo church: the app on a server of its own (features/phone-start).
  if (isPhoneDemo()) {
    const { startPhoneDemo } = await import(
      './features/phone-start/service/startPhoneDemo'
    )
    if (await startPhoneDemo(router.history)) await showApp()
    return
  }
  if (needsApiUrlConfiguration()) {
    await showApp()
    return
  }

  const apiUrl = getApiUrl()
  if (!apiUrl) {
    await showApp()
    return
  }

  updateLoadingMessage(startupText('connecting'))
  // Remembered among the phone's accounts, with a way out from the start:
  // Cancel, or another account (features/phone-accounts).
  rememberPhoneAccount()
  const device = joinedDevice(apiUrl)
  // Paired by code, and connected before: the computer is reached behind it.
  if (!device && mayOpenBeforeComputer(apiUrl) && recallUser()) {
    void connectBehindApp({
      apiOrigin: new URL(apiUrl).origin,
      connect: () => openKnownComputer(apiUrl),
      use: (tunnel) => useTunnel(tunnel, apiUrl),
    })
    return showApp(undefined, { atOnce: true })
  }
  showConnectingActions()
  // Joined by an invite: on its own copy, the church computer behind it.
  const church =
    churchOfDevice(device) ?? (device && (await findJoinedChurch(device)))
  if (church) {
    updateLoadingMessage(startupText('starting'))
    const { startPhoneChurch } = await import(
      './features/phone-join/service/startPhoneChurch'
    )
    if (!(await startPhoneChurch(church))) return
    await timeJoinStep('start: app shown', () => showApp())
    restorePlace()
    return
  }
  // Away from the church Wi-Fi, over the WebRTC tunnel (Settings > Phones).
  const joinedByInvite = device !== null
  await timeJoinStep('start: computer reached', () =>
    reachComputer(apiUrl, { startOverOnClose: joinedByInvite }),
  )
  // Joined by an invite: signed in as its device's user, as the web app is.
  await timeJoinStep('start: signed in', () => signInJoinedPhone(apiUrl))
  const result = await timeJoinStep('start: computer ready', () =>
    pollServerHealth(apiUrl, {
      fetchFn: apiFetch,
      retryDelayMs,
      unreachableBudgetMs: PHONE_UNREACHABLE_BUDGET_MS,
    }),
  )

  if (result.status === 'ready') {
    await timeJoinStep('start: app shown', () => showApp())
    return
  }

  // Retried on its own: reported once, not on every try.
  if (!phoneFailureReported) reportStartupFailure(result, 'remote')
  phoneFailureReported = true
  if (result.status === 'boot_failed') {
    setLoadingError(
      startupText('errorRemote'),
      startupText('retryHint'),
      { label: startupText('retry'), onClick: () => void runMobileStartup() },
      result.message,
    )
    return
  }
  // Off the church Wi-Fi with Church Hub's backend down there is no way to
  // the computer: say so plainly and keep trying on our own.
  let retried = false
  const retry = () => {
    if (retried) return
    retried = true
    void runMobileStartup()
  }
  void waitBeforeRetry(PHONE_RETRY_MS).then(retry)
  setLoadingError(
    startupText('pcUnreachable'),
    startupText('pcUnreachableHint'),
    {
      label: startupText('retry'),
      onClick: retry,
    },
    undefined,
    false,
  )
}

/**
 * A hub link tapped while the phone app runs (features/app-links): its
 * page in place when the app shows one of the church's (not the demo
 * church's); else the app starts over on it, which opens a shared song
 * or screen without the computer, and any page on a phone not paired yet
 * once it is.
 */
function goToAppAddress(address: string): void {
  const { pathname } = new URL(address, window.location.origin)
  const inPlace =
    isAppMounted() &&
    !needsApiUrlConfiguration() &&
    !isPhoneDemo() &&
    !isStandalonePage(window.location.pathname) &&
    !isStandalonePage(pathname) &&
    !isPairingLink(pathname)
  if (inPlace) void router.navigate({ href: address })
  else startAppOn(address)
}

/** The launch link's page, or none when the phone can't say (logged). */
function launchAddress(): Promise<string | null> {
  return takeLaunchAddress().catch((error) => {
    captureError(error, { source: 'startup', component: 'app-links' })
    return null
  })
}

/**
 * The phone app's start, on the page a hub link opened it for: a shared
 * song or screen at once, any other page once connected to the computer.
 */
async function runPhoneApp(): Promise<void> {
  // Listening first: a link tapped meanwhile isn't missed (opened once).
  listenForAppLinks(goToAppAddress).catch((error) =>
    captureError(error, { source: 'startup', component: 'app-links' }),
  )
  // The demo keeps nothing of the phone's, nor the link it was opened
  // with (opened before it, though the demo can't tell: its storage is
  // its own): it starts on its own first page.
  const address = isPhoneDemo() ? null : await launchAddress()
  if (address) {
    router.history.replace(address)
    // The address bar follows only later, and the start reads it next.
    router.history.flush()
    // An invite's chat keys: this page's address had none until now.
    takeChatKeysOfPage()
  }
  if (isPairingLink()) return openPairingLink()
  if (isStandalonePage(window.location.pathname)) return showApp()
  return runMobileStartup()
}

// See vite-env.d.ts to set type
if (typeof window !== 'undefined') {
  // See `vite.config.ts` for all defined values.
  window.__appVersion = __appVersion
  window.__envMode = __envMode
  // styles.css: what the desktop would draw in its own colours.
  if (isTauri && getCurrentPlatform() === 'linux') {
    document.documentElement.dataset.desktop = 'linux'
    keepMediaVolume()
  }

  const guestChatLink = isTauri
    ? null
    : parseGuestChatUrl(new URL(window.location.href))
  if (window.location.pathname.startsWith('/monitor-badge/')) {
    // A monitor badge reads nothing from the server and is up for three
    // seconds: it draws at once instead of waiting through the start-up.
    hideLoadingScreen()
    mountReact()
  } else if (isSignalPage(window.location.pathname)) {
    // The phone test-signal page needs no sign-in and no start-up: it is
    // opened by its link from the computer that serves it.
    void connected.then(() => showApp())
  } else if (guestChatLink) {
    // A chat room's secret link on the church network: the guest page
    // alone, signed in with the link (never the app).
    connected
      .then(() => import('./features/chat/guest/service/startGuestChat'))
      .then(({ startGuestChat }) => startGuestChat(guestChatLink))
      .catch((error) =>
        captureError(error, { source: 'startup', component: 'chat-guest' }),
      )
  } else if (isTauri) {
    logClientTiming('tauri_block_start')
    const startup = isMobile() ? runPhoneApp() : runDesktopStartup()
    startup.catch((error) => {
      // biome-ignore lint/suspicious/noConsole: error logging for startup
      console.error('[router] Unexpected startup error:', error)
      captureError(error, { source: 'startup', component: 'router' })
      setLoadingError(
        startupText('errorUnreachable'),
        startupText('retryHint'),
        {
          label: startupText('retry'),
          onClick: () => window.location.reload(),
        },
        error instanceof Error ? error.message : String(error),
      )
    })
  } else {
    // Not in Tauri (web/dev) — the server is already up: mount at once, once
    // a direct screen link (T-214) has signed the device in. The web app may
    // hold the start until it reached its server: the first page's code
    // downloads meanwhile.
    const pageCode = Promise.allSettled(firstPageCode())
    connected
      .then((ready) => ready && signInWithScreenLink())
      .then((signedIn) => {
        if (!signedIn) return
        return showApp(pageCode)
      })
      .catch((error) => {
        captureError(error, { source: 'startup', component: 'screen-links' })
        setLoadingError(
          startupText('errorUnreachable'),
          startupText('retryHint'),
          {
            label: startupText('retry'),
            onClick: () => window.location.reload(),
          },
          error instanceof Error ? error.message : String(error),
        )
      })
  }
}

logClientTiming('script_complete')
