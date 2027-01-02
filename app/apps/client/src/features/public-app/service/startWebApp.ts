import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import {
  type BootStep,
  OtherTabError,
  openSharedServer,
  type SharedServer,
} from '~/features/browser-server'
import type { PresentationState } from '~/features/presentation/types'
import { tunnelFetch } from '~/features/remote-access'
import { parseScreenLinkUrl } from '~/features/screen-links/service/screenLinkUrl'
import { startScreenDisplay } from '~/features/screen-links/service/startScreenDisplay'
import {
  setLoadingError,
  updateLoadingHint,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { captureError } from '~/utils/error-handler'
import { activateChurch, type ChurchBinding } from './churchBinding'
import { churchStart } from './churchServer'
import { type PcConnection, reachPc } from './connectToPc'
import { enterChurchPc, openChurchHere } from './openChurchHere'
import { type ChurchSession, openChurchSession } from './openChurchSession'
import { setPageChurch } from './pageChurch'
import { placeApp } from './placeApp'
import { reloadIfRemoved } from './reloadIfRemoved'
import { loadApp, runApp, showLoadedApp, startOverOnClose } from './runApp'
import { showBootStep } from './showBootStep'
import { markStep } from '../utils/markStep'

/** A start that stops at a notice: a failed link, or a removed device. */
export type WebAppNotice = Exclude<
  ChurchSession,
  { kind: 'joined' } | { kind: 'notJoined' }
>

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

/** What the loading page says while this browser's own server starts. */
const WHILE_STARTING = {
  onStep: (step: BootStep) => {
    markStep(`server-${step}`)
    showBootStep(step)
  },
  onWaiting: () => {
    updateLoadingMessage(startupText('waitingForTab'))
    updateLoadingHint(startupText('waitingForTabHint'))
  },
}

/** Opens a church or a guest's library here; a failure is said on the loading page. */
async function openOrSayWhy(open: () => Promise<void>): Promise<void> {
  try {
    await open()
  } catch (error) {
    if (error instanceof OtherTabError) {
      failed(startupText('otherTab'), startupText('otherTabHint'))
      return
    }
    failed(startupText('errorWebStart'), startupText('retryHint'), error)
  }
}

/**
 * Whether the browser presents by itself now, the church computer on but
 * silent: the app stays where its screens are.
 */
async function presentsHere({ tunnel, userToken }: SharedServer) {
  const response = await tunnelFetch(
    tunnel,
    new Request('http://church-pc.invalid/api/presentation/state'),
    userToken,
  )
  if (!response.ok) return false
  const { data } = (await response.json()) as { data?: PresentationState }
  return (
    !!data?.isPresenting &&
    !data.isHidden &&
    Boolean(data.currentSongSlideId || data.temporaryContent)
  )
}

/** A device whose user the service never named: only the church PC opens its church. */
async function startOnChurchPc(
  binding: ChurchBinding,
  app: Promise<unknown>,
  firstLook: Promise<PcConnection | null>,
): Promise<void> {
  updateLoadingMessage(startupText('reachingChurchPc'))
  const pc = await firstLook
  if (!pc) {
    failed(startupText('needsOnlineOnce'), startupText('retryHint'))
    return
  }
  activateChurch(binding.churchId)
  await enterChurchPc(pc, binding, startOverOnClose)
  return showLoadedApp(app)
}

/**
 * A joined device: the church's server in this browser, synced through the
 * cloud, at once; the church PC is reached behind the app (over WebRTC,
 * T-174), which goes on there once it answers (openChurchHere).
 */
async function startChurch(binding: ChurchBinding): Promise<void> {
  placeApp(binding)
  setPageChurch(binding.churchId)
  // Beside each other, not one after the other: each takes seconds on 4G.
  const app = loadApp()
  const firstLook = reachPc(binding)
  void firstLook.then(() => markStep('pc-tried'))
  const start = churchStart(binding)
  if (!start) return startOnChurchPc(binding, app, firstLook)
  return openOrSayWhy(async () => {
    await openChurchHere({
      church: binding,
      start,
      firstLook,
      events: {
        ...WHILE_STARTING,
        onRevoked: () => void reloadIfRemoved(binding),
      },
      onReady: () => {
        markStep('server-ready')
        // The church runs in this browser now: it becomes its active one.
        activateChurch(binding.churchId)
      },
      useComputer: startOverOnClose,
      staysHere: presentsHere,
    })
    await showLoadedApp(app)
  })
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

/** No church: a guest on the library a new PC starts with. */
export function startGuest(): Promise<void> {
  placeApp(null)
  const app = loadApp()
  setAppRuntime('guest')
  return openOrSayWhy(async () => {
    const server = await openSharedServer(
      { type: 'start', mode: 'guest' },
      {
        ...WHILE_STARTING,
        onRevoked: () => {},
        onPcLive: () => {},
        onLead: () => {},
        onStepDown: () => {},
      },
    )
    markStep('server-ready')
    await runApp(app, server.tunnel, server.userToken)
  })
}
