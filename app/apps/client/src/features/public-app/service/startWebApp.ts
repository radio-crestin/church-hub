import { WEB_APP_API_ORIGIN } from '~/config'
import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import {
  type BrowserServer,
  OtherTabError,
  openSharedServer,
  type StartMessage,
} from '~/features/browser-server'
import { startLiveMesh } from '~/features/live-mesh'
import { installTunnel, type Tunnel } from '~/features/remote-access'
import {
  hostScreensInBrowser,
  startScreenHost,
  stopScreenHost,
} from '~/features/screen-links/service/screenHost'
import { parseScreenLinkUrl } from '~/features/screen-links/service/screenLinkUrl'
import { startScreenDisplay } from '~/features/screen-links/service/startScreenDisplay'
import { holdAppStart, releaseAppStart } from '~/features/startup/appStartGate'
import {
  setLoadingError,
  updateLoadingHint,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { setStoredUserToken } from '~/service/api-url'
import { captureError } from '~/utils/error-handler'
import {
  activateChurch,
  type ChurchBinding,
  markFoundingSent,
} from './churchBinding'
import { connectToPc } from './connectToPc'
import { moveToChurchPc } from './moveToChurchPc'
import { type ChurchSession, openChurchSession } from './openChurchSession'
import { setPageChurch } from './pageChurch'
import { placeApp } from './placeApp'
import { reloadIfRemoved } from './reloadIfRemoved'
import { showBootStep } from './showBootStep'
import { markStep } from '../utils/markStep'

/** A start that stops at a notice: a failed link, or a removed device. */
export type WebAppNotice = Exclude<
  ChurchSession,
  { kind: 'joined' } | { kind: 'notJoined' }
>

/**
 * The app's code (the router and its first page), downloading while the
 * start still finds its server; it mounts once runApp lets it.
 */
function loadApp(): Promise<unknown> {
  holdAppStart()
  markStep('app-requested')
  const app = import('~/router')
  // Awaited in runApp, which reports a failure; until then it isn't unhandled.
  app.catch(() => {})
  return app
}

/** The full app, on the server the tunnel reaches (the router mounts it). */
async function runApp(
  app: Promise<unknown>,
  tunnel: Tunnel,
  userToken?: string,
): Promise<void> {
  if (userToken) setStoredUserToken(userToken)
  installTunnel(tunnel, WEB_APP_API_ORIGIN)
  // A server gone (the PC turned off): the next start finds the way again.
  tunnel.onClose(() => window.location.reload())
  releaseAppStart()
  await app
  markStep('app-loaded')
}

/** A start that can't go on; `error`, a failure, is reported (a notice isn't). */
function failed(message: string, hint: string, error?: unknown): void {
  if (error) captureError(error, { source: 'startup', component: 'web-app' })
  setLoadingError(
    message,
    hint,
    { label: startupText('retry'), onClick: () => window.location.reload() },
    error instanceof Error ? error.message : undefined,
    Boolean(error),
  )
}

/** What a church's tab does as it runs the church's server, and stops. */
interface ServerRole {
  onLead: (server: BrowserServer) => void
  onStepDown: () => void
}

const NO_ROLE: ServerRole = { onLead: () => {}, onStepDown: () => {} }

/**
 * Runs the church server in this browser, a church's or a guest's, shared
 * by every tab (and display window) of this browser on the same database:
 * one runs it, the others use it, and another takes it over when that one
 * goes. False: it couldn't start, and the loading page says so.
 */
async function runBrowserServer(
  start: StartMessage,
  app: Promise<unknown>,
  role: ServerRole = NO_ROLE,
  onRevoked: () => void = () => {},
  onStarted: () => void = () => {},
): Promise<boolean> {
  setAppRuntime(start.mode === 'guest' ? 'guest' : 'browser')
  try {
    const server = await openSharedServer(start, {
      onStep: (step) => {
        markStep(`server-${step}`)
        showBootStep(step)
      },
      onRevoked,
      onPcLive: moveToChurchPc,
      onWaiting: () => {
        updateLoadingMessage(startupText('waitingForTab'))
        updateLoadingHint(startupText('waitingForTabHint'))
      },
      ...role,
    })
    markStep('server-ready')
    onStarted()
    await runApp(app, server.tunnel, server.userToken)
    return true
  } catch (error) {
    if (error instanceof OtherTabError) {
      failed(startupText('otherTab'), startupText('otherTabHint'))
      return false
    }
    failed(startupText('errorWebStart'), startupText('retryHint'), error)
    return false
  }
}

/**
 * A joined device: the church PC when it answers (over WebRTC, T-174),
 * else the church's server in this browser, synced through the cloud.
 */
async function startChurch(binding: ChurchBinding): Promise<void> {
  placeApp(binding)
  setPageChurch(binding.churchId)
  // Beside the PC's connection, not after it: both take seconds on 4G.
  const app = loadApp()
  updateLoadingMessage(startupText('reachingChurchPc'))
  const tunnel = await connectToPc(binding)
  markStep('pc-tried')
  if (tunnel) {
    // On the PC, no database here: it can be the browser's church at once.
    activateChurch(binding.churchId)
    setAppRuntime('churchPc')
    return runApp(app, tunnel)
  }

  const { deviceId, userId, founded } = binding
  if (!deviceId || !userId) {
    failed(startupText('needsOnlineOnce'), startupText('retryHint'))
    return
  }
  let leaveMesh: (() => Promise<void>) | null = null
  await runBrowserServer(
    {
      type: 'start',
      mode: 'church',
      church: {
        serviceUrl: binding.serviceUrl,
        churchId: binding.churchId,
        readUrl: binding.readUrl,
        token: binding.token,
        deviceId,
        userId,
        founded,
        account: binding.account,
      },
    },
    app,
    {
      onLead: (server) => {
        // Founded and sent up: the next start is a member's like any other.
        if (founded) markFoundingSent(binding.churchId)
        // Its slides and edits reach the church's devices online over WebRTC.
        leaveMesh = startLiveMesh(server, binding)
        // Other devices show its screens through it while the PC is off (T-214).
        startScreenHost(server, {
          relay: binding.relayUrl,
          churchId: binding.churchId,
          pcRoom: binding.pcSignalId,
        }).catch((error) =>
          captureError(error, { source: 'startup', component: 'screen-links' }),
        )
      },
      // A visible tab takes the server over: the mesh and the links go with it.
      onStepDown: () => {
        void leaveMesh?.()
        leaveMesh = null
        void stopScreenHost()
      },
    },
    () => void reloadIfRemoved(binding),
    () => {
      // The church runs in this browser now: it becomes the browser's active one.
      activateChurch(binding.churchId)
      hostScreensInBrowser()
    },
  )
}

/**
 * The web app's start (`bun run build:public`): the full app, on the church
 * PC or on the church's server running in this browser; with no church, as
 * a guest on the Church Hub library a new PC starts with. A link that
 * failed, or a device the church removed, says so first.
 */
export async function startWebApp(): Promise<WebAppNotice | null> {
  updateLoadingMessage(startupText('starting'))
  // A screen link another device opened (T-214): that screen, nothing else.
  const screenLink = parseScreenLinkUrl(new URL(window.location.href))
  if (screenLink) {
    await startScreenDisplay(screenLink)
    return null
  }
  markStep('app-start')
  const session = await openChurchSession()
  markStep('session-opened')
  if (session.kind === 'joined') await startChurch(session.binding)
  else if (session.kind === 'notJoined') await startGuest()
  else return session
  return null
}

/**
 * No church: a guest on the library a new PC starts with (the phone app's
 * no-account mode too). False: it couldn't start, and says so.
 */
export function startGuest(): Promise<boolean> {
  placeApp(null)
  return runBrowserServer({ type: 'start', mode: 'guest' }, loadApp())
}
