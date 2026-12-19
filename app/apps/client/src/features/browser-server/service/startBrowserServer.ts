import {
  createTunnel,
  type Tunnel,
} from '~/features/remote-access/tunnel/createTunnel'
import { whenLoadingScreenGone } from '~/features/startup/whenLoadingScreenGone'
import { createLogger } from '~/utils/logger'
import { OtherTabError } from './otherTabError'
import { prefetchSqliteWasm } from './prefetchSqliteWasm'
import { requestLock, tabsCanShare } from './requestLock'
import type {
  BootMessage,
  BootStep,
  ConnectMessage,
  ForgetMessage,
  MeshReceiveMessage,
  MeshSendMessage,
  PrefetchMessage,
  ShownMessage,
  StartMessage,
  StopMessage,
} from '../worker/protocol'
import { churchKey, LEGACY_LOCK, serverLockName } from '../worker/serverNames'

const logger = createLogger('browser-server')

function createServerWorker(): Worker {
  return new Worker(
    new URL('../worker/browserServer.worker.ts', import.meta.url),
    { type: 'module', name: 'church-hub-server' },
  )
}

/** Runs `forget` in a worker of its own; whether it deleted everything. */
function forgetInWorker(churchId: string): Promise<boolean> {
  const worker = createServerWorker()
  return new Promise<boolean>((resolve) => {
    worker.onmessage = (event: MessageEvent<BootMessage>) => {
      if (event.data.type === 'forgotten') resolve(event.data.done)
    }
    worker.onerror = () => resolve(false)
    worker.postMessage({ type: 'forget', churchId } satisfies ForgetMessage)
  }).finally(() => worker.terminate())
}

/**
 * Deletes what this browser kept of a church (its database): the device
 * left it, or the church removed it. False while a tab runs the church's
 * server, or one of an older version runs the shared pool of before: it is
 * left for a later start.
 */
export async function forgetChurchDatabase(churchId: string): Promise<boolean> {
  if (!tabsCanShare()) return forgetInWorker(churchId)
  const lock = await requestLock(serverLockName(churchKey(churchId)), {
    ifAvailable: true,
  })
  if (!lock) return false
  // Only a tab of an older version holds it alone: the forget waits for a later start.
  const legacy = await requestLock(LEGACY_LOCK, {
    mode: 'shared',
    ifAvailable: true,
  })
  try {
    return legacy ? await forgetInWorker(churchId) : false
  } finally {
    legacy?.release()
    lock.release()
  }
}

/**
 * Loads the browser server's code and downloads what a church's first
 * start reads into the browser's cache, then lets the worker go: the start
 * that follows (on the next page) finds them there.
 */
export async function prefetchBrowserServer(): Promise<void> {
  const worker = createServerWorker()
  await new Promise<void>((resolve) => {
    worker.onmessage = (event: MessageEvent<BootMessage>) => {
      if (event.data.type === 'prefetched') resolve()
    }
    worker.onerror = () => resolve()
    worker.postMessage({ type: 'prefetch' } satisfies PrefetchMessage)
  })
  worker.terminate()
}

export interface BrowserServer {
  tunnel: Tunnel
  /** Whom the page signs in as (X-User-Auth). */
  userToken: string
  /** False when the browser keeps nothing (no OPFS): memory only. */
  persistent: boolean
  /** A channel of its own to the server, for another page (a display). */
  openPort: () => MessagePort
  /** The worker's side of the church's mesh, which the page runs (live-mesh). */
  mesh: {
    onSend: (listener: (message: MeshSendMessage['message']) => void) => void
    receive: (received: Omit<MeshReceiveMessage, 'type'>) => void
  }
  /**
   * Stops the server, its database's files let go for another tab, then
   * ends the worker; its tunnel closes.
   */
  stop: () => Promise<void>
}

/** How long a stopping worker gets to let its database go. */
const STOP_MS = 8000

/** Asks the worker to let its database go, then ends it. */
function stopWorker(worker: Worker): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, STOP_MS)
    worker.addEventListener('message', (event: MessageEvent<BootMessage>) => {
      if (event.data.type !== 'stopped') return
      clearTimeout(timer)
      resolve()
    })
    worker.postMessage({ type: 'stop' } satisfies StopMessage)
  }).finally(() => worker.terminate())
}

/**
 * Starts the church server in a Web Worker of this page (T-175): its
 * database on sqlite-wasm, a church's synced or a guest's own. Resolves
 * once it is ready, with the tunnel the page reaches it through: the same
 * the church PC answers over WebRTC. Another tab holding the database's
 * files: OtherTabError (the page runs it only once it holds the database's
 * lock: openSharedServer). `onRevoked`: the sync service refused the
 * church's device token. `onPcLive`: the church PC holds the live state
 * (T-3044). `pageShown`: when the worker may fill in the rest of the
 * library (fillLibrary), by default once the loading page is gone.
 */
export function startBrowserServer(
  start: StartMessage,
  onStep: (step: BootStep) => void,
  onRevoked: () => void,
  onPcLive: () => void = () => {},
  pageShown: () => Promise<void> = whenLoadingScreenGone,
): Promise<BrowserServer> {
  prefetchSqliteWasm()
  const worker = createServerWorker()
  const channel = {
    send: (text: string) => worker.postMessage(text),
    close: () => worker.terminate(),
    onmessage: null as ((event: MessageEvent) => void) | null,
    onclose: null as ((event: Event) => void) | null,
  }

  let onMeshSend: (message: MeshSendMessage['message']) => void = () => {}

  return new Promise((resolve, reject) => {
    worker.onerror = (event) => {
      logger.error(`The browser server stopped: ${event.message}`)
      // Its database's files go with it, before the tab lets its lock go.
      worker.terminate()
      reject(new Error(event.message || 'The browser server stopped'))
      channel.onclose?.(new Event('close'))
    }
    worker.onmessage = (event: MessageEvent<BootMessage | string>) => {
      const message = event.data
      if (typeof message === 'string') {
        channel.onmessage?.(event)
        return
      }
      if (message.type === 'progress') onStep(message.step)
      if (message.type === 'revoked') onRevoked()
      if (message.type === 'pcLive') onPcLive()
      if (message.type === 'meshSend') onMeshSend(message.message)
      if (message.type === 'failed') {
        worker.terminate()
        reject(
          message.otherTab ? new OtherTabError() : new Error(message.message),
        )
      }
      if (message.type === 'ready') {
        void pageShown().then(() =>
          worker.postMessage({ type: 'shown' } satisfies ShownMessage),
        )
        const tunnel = createTunnel(channel)
        resolve({
          tunnel,
          userToken: message.userToken,
          persistent: message.persistent,
          openPort: () => {
            const { port1, port2 } = new MessageChannel()
            worker.postMessage({ type: 'connect' } satisfies ConnectMessage, [
              port1,
            ])
            return port2
          },
          mesh: {
            onSend: (listener) => {
              onMeshSend = listener
            },
            receive: (received) =>
              worker.postMessage({
                type: 'meshReceive',
                ...received,
              } satisfies MeshReceiveMessage),
          },
          stop: () => stopWorker(worker).then(() => tunnel.close()),
        })
      }
    }
    worker.postMessage(start)
  })
}
