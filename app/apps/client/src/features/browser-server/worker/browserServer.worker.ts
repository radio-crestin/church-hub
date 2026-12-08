/**
 * The browser server: the church server's own HTTP API and database, run in
 * this Web Worker on sqlite-wasm (T-175), for a web app no church PC
 * answers. The page starts it (StartMessage), hears it boot (BootMessage),
 * then talks to it as to the PC: over the tunnel's protocol.
 */
import './shims/globals'

import { bootBrowserServer, prefetchChurchStart } from './bootBrowserServer'
import { DatabaseHeldError, releaseStorage, type Storage } from './database'
import { fillLibrary } from './fillLibrary'
import { forgetChurchFiles } from './forgetChurchFiles'
import type {
  BootMessage,
  ConnectMessage,
  ForgetMessage,
  MeshReceiveMessage,
  PrefetchMessage,
  ServerEvent,
  StartMessage,
  StopMessage,
} from './protocol'
import { serveTabs } from './serveTabs'
import { workerTarget } from './workerTarget'
import { createFetchHandler } from '../../../../../server/src/http/createFetchHandler'
import { createMeshBridge } from '../../../../../server/src/service/live-mesh/createMeshBridge'
import { startLiveSync } from '../../../../../server/src/service/live-sync'
import { createTunnelSession } from '../../../../../server/src/service/remote-access/tunnelSession'
import { onTokenRefused } from '../../../../../server/src/service/sync/cloud/tokenRefused'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

const post = (message: BootMessage | string) => self.postMessage(message)

/** The page's mesh, as this worker's live sync sees it. */
const mesh = createMeshBridge((message) => post({ type: 'meshSend', message }))

let session: ReturnType<typeof createTunnelSession> | null = null
let target: ReturnType<typeof workerTarget> | null = null
let storage: Storage | null = null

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
    target = workerTarget(createFetchHandler())
    session = createTunnelSession(post, target)
    post({
      type: 'ready',
      userToken: booted.userToken,
      persistent: storage.pool !== null,
    })
    tabs?.serve(target, booted.userToken)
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
  fillLibrary(message).catch((error) =>
    logger.error(
      `Filling the library failed: ${error instanceof Error ? error.stack : error}`,
    ),
  )
}

/** A display window's own session, on the port the page handed over. */
function connect(port: MessagePort | undefined): void {
  if (!port || !target) return
  const display = createTunnelSession((text) => port.postMessage(text), target)
  port.onmessage = (event: MessageEvent<string>) => display.receive(event.data)
}

async function forget({ churchId }: ForgetMessage): Promise<void> {
  post({ type: 'forgotten', done: await forgetChurchFiles(churchId) })
}

/** Another tab takes the server over: the database's files go to it. */
function stop(): void {
  try {
    if (storage) releaseStorage(storage)
  } catch (error) {
    logger.warning(`The database was not released cleanly: ${error}`)
  }
  post({ type: 'stopped' })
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
  else if (event.data.type === 'stop') stop()
}
