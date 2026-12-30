/**
 * The browser server: the church server's own HTTP API and database, run in
 * this Web Worker on sqlite-wasm (T-175), for a web app no church PC
 * answers. The page starts it (StartMessage), hears it boot (BootMessage),
 * then talks to it as to the PC: over the tunnel's protocol.
 */
import './shims/globals'

import { isWebApp } from '~/config'
import { answerDurably } from './answerDurably'
import { bootBrowserServer, prefetchChurchStart } from './bootBrowserServer'
import { DatabaseHeldError, releaseStorage, type Storage } from './database'
import { startDemoStandIns } from './demo/startDemoStandIns'
import { fillLibrary, stopFillingLibrary } from './fillLibrary'
import { forgetChurchFiles } from './forgetChurchFiles'
import {
  needsChurchPc,
  needsChurchPcInDemo,
  needsChurchPcOnPhone,
} from './pcOnlyRoutes'
import type {
  BootMessage,
  ConnectMessage,
  ForgetMessage,
  MeshReceiveMessage,
  PrefetchMessage,
  SendUnsentMessage,
  ServerEvent,
  ShownMessage,
  StartMessage,
  StopMessage,
} from './protocol'
import { serveTabs } from './serveTabs'
import { workerTarget } from './workerTarget'
import { createFetchHandler } from '../../../../../server/src/http/createFetchHandler'
import { followCountdown } from '../../../../../server/src/service/countdown'
import { createMeshBridge } from '../../../../../server/src/service/live-mesh/createMeshBridge'
import {
  startLiveSync,
  stopLiveSync,
} from '../../../../../server/src/service/live-sync'
import { startMixing } from '../../../../../server/src/service/mixing'
import { setScheduleCountdownResolver } from '../../../../../server/src/service/presentation/presentation-state'
import {
  createTunnelSession,
  pageLink,
} from '../../../../../server/src/service/remote-access/tunnelSession'
import { stepCountdown } from '../../../../../server/src/service/schedule-automation'
import {
  cloudSyncSettled,
  runCloudSyncCycle,
} from '../../../../../server/src/service/sync/cloud/runCloudSyncCycle'
import { onTokenRefused } from '../../../../../server/src/service/sync/cloud/tokenRefused'
import { hasPendingChanges } from '../../../../../server/src/service/sync/hasPendingChanges'
import { stopSyncScheduler } from '../../../../../server/src/service/sync/scheduler'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

const post = (message: BootMessage | string) => self.postMessage(message)

/** The page's mesh, as this worker's live sync sees it. */
const mesh = createMeshBridge((message) => post({ type: 'meshSend', message }))

let session: ReturnType<typeof createTunnelSession> | null = null
let target: ReturnType<typeof workerTarget> | null = null
let storage: Storage | null = null
/** What the database fills in behind the pages, until it is in (fillLibrary). */
let filling: Promise<void> = Promise.resolve()
/** The page that started this server said it is on screen (ShownMessage). */
let pageIsShown = () => {}
const pageShown = new Promise<void>((resolve) => {
  pageIsShown = resolve
})

/** The routes only the church PC can do, by where this server runs. */
function refusedRoutes(mode: StartMessage['mode']) {
  if (mode === 'demo') return needsChurchPcInDemo
  return mode === 'church' && !isWebApp ? needsChurchPcOnPhone : needsChurchPc
}

async function start(message: StartMessage): Promise<void> {
  // The browser's other tabs of this database hear what its page hears.
  const tabs = message.tabs ? await serveTabs(message.tabs) : null
  const report = (event: ServerEvent) => {
    post(event)
    tabs?.announce(event)
  }
  // A revoked device loses the church on the request that finds it out.
  if (message.mode === 'church')
    onTokenRefused(() => report({ type: 'revoked' }))
  try {
    const booted = await bootBrowserServer(message, (step) =>
      report({ type: 'progress', step }),
    )
    storage = booted.storage
    const isDemo = message.mode === 'demo'
    setScheduleCountdownResolver(stepCountdown)
    followCountdown()
    target = workerTarget(
      createFetchHandler(),
      (answer) => answerDurably(booted.storage, answer),
      refusedRoutes(message.mode),
      isDemo ? startDemoStandIns() : undefined,
    )
    session = createTunnelSession(pageLink(post), target)
    post({
      type: 'ready',
      userToken: booted.userToken,
      persistent: storage.pool !== null,
    })
    tabs?.serve(target, booted.userToken)
    // The demo's mixer: the demo mixer, simulated in this worker.
    if (isDemo) void startMixing()
    // The church's screens, in step with its other devices (T-3044).
    if (message.mode === 'church') {
      startLiveSync({
        onPcLive: () => report({ type: 'pcLive' }),
        openMesh: () => mesh.port,
      })
    }
  } catch (error) {
    const otherTab = error instanceof DatabaseHeldError
    if (!otherTab) {
      logger.error(
        `Boot failed: ${error instanceof Error ? error.stack : error}`,
      )
    }
    post({
      type: 'failed',
      message: error instanceof Error ? error.message : String(error),
      otherTab,
    })
    return
  }
  // The pages show; what the database still lacks fills in behind them.
  filling = fillLibrary(message, pageShown).catch((error) =>
    logger.error(
      `Filling the library failed: ${error instanceof Error ? error.stack : error}`,
    ),
  )
}

/** A display window's own session, on the port the page handed over. */
function connect(port: MessagePort | undefined): void {
  if (!port || !target) return
  const display = createTunnelSession(
    pageLink((text) => port.postMessage(text)),
    target,
  )
  port.onmessage = (event: MessageEvent<string>) => display.receive(event.data)
}

async function forget({ churchId }: ForgetMessage): Promise<void> {
  post({ type: 'forgotten', done: await forgetChurchFiles(churchId) })
}

/** How long a stop waits for a sync cycle (its upload) or a fill under way to finish. */
const SETTLE_MS = 5000

/**
 * Another tab takes the server over: its background work stops first (the
 * schedule, the live state, the library filling in), a sync cycle and a
 * slice of the library under way finish, then the database's files go to
 * that tab.
 */
async function stop(): Promise<void> {
  stopSyncScheduler()
  stopFillingLibrary()
  try {
    await stopLiveSync()
    await Promise.race([
      Promise.all([cloudSyncSettled(), filling]),
      new Promise((resolve) => setTimeout(resolve, SETTLE_MS)),
    ])
    if (storage) releaseStorage(storage)
  } catch (error) {
    logger.warning(`The database was not released cleanly: ${error}`)
  }
  post({ type: 'stopped' })
}

/**
 * Sends what was edited here and not sent yet, in a cycle of its own.
 * Nothing: it is done at once, even while the church's first copy, which
 * takes a slow phone a minute, is still coming in.
 */
async function sendUnsent(): Promise<void> {
  if (!hasPendingChanges()) return post({ type: 'sent', done: true })
  const { success } = await runCloudSyncCycle({ waitsItsTurn: true })
  post({ type: 'sent', done: success })
}

async function prefetch(): Promise<void> {
  try {
    await prefetchChurchStart()
  } catch (error) {
    logger.warning(
      `Prefetch failed: ${error instanceof Error ? error.message : error}`,
    )
  }
  post({ type: 'prefetched' })
}

self.onmessage = (
  event: MessageEvent<
    | StartMessage
    | ConnectMessage
    | ForgetMessage
    | PrefetchMessage
    | MeshReceiveMessage
    | SendUnsentMessage
    | ShownMessage
    | StopMessage
    | string
  >,
) => {
  if (typeof event.data === 'string') session?.receive(event.data)
  else if (event.data.type === 'meshReceive') {
    mesh.receive(event.data.message, event.data.from)
  } else if (event.data.type === 'start') void start(event.data)
  else if (event.data.type === 'connect') connect(event.ports[0])
  else if (event.data.type === 'forget') void forget(event.data)
  else if (event.data.type === 'prefetch') void prefetch()
  else if (event.data.type === 'sendUnsent') void sendUnsent()
  else if (event.data.type === 'shown') pageIsShown()
  else if (event.data.type === 'stop') void stop()
}
