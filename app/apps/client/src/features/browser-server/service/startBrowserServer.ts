import {
  createTunnel,
  type Tunnel,
} from '~/features/remote-access/tunnel/createTunnel'
import { holdServerLock } from './holdServerLock'
import type {
  BootMessage,
  BootStep,
  ConnectMessage,
  ForgetMessage,
  MeshReceiveMessage,
  MeshSendMessage,
  PrefetchMessage,
  StartMessage,
} from '../worker/protocol'

function createServerWorker(): Worker {
  return new Worker(
    new URL('../worker/browserServer.worker.ts', import.meta.url),
    { type: 'module', name: 'church-hub-server' },
  )
}

/**
 * Deletes what this browser kept of a church (its database): the device
 * left it, or the church removed it. False while another tab holds the
 * database: it is left for a later start.
 */
export async function forgetChurchDatabase(churchId: string): Promise<boolean> {
  try {
    await holdServerLock()
  } catch {
    return false
  }
  const worker = createServerWorker()
  await new Promise<void>((resolve) => {
    worker.onmessage = (event: MessageEvent<BootMessage>) => {
      if (event.data.type === 'forgotten') resolve()
    }
    worker.onerror = () => resolve()
    worker.postMessage({ type: 'forget', churchId } satisfies ForgetMessage)
  })
  worker.terminate()
  return true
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
}

/**
 * Starts the church server in a Web Worker of this page (T-175): its
 * database on sqlite-wasm, a church's synced or a guest's own. Resolves
 * once it is ready, with the tunnel the page reaches it through: the same
 * the church PC answers over WebRTC. Another tab running it already:
 * OtherTabError (not for the demo, which stores nothing). `onRevoked`: the
 * sync service refused the church's device token. `onPcLive`: the church PC
 * holds the live state (T-3044).
 */
export async function startBrowserServer(
  start: StartMessage,
  onStep: (step: BootStep) => void,
  onRevoked: () => void,
  onPcLive: () => void = () => {},
): Promise<BrowserServer> {
  // The demo keeps nothing, so it never stands in another tab's way.
  if (start.mode !== 'demo') await holdServerLock()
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
        reject(new Error(message.message))
      }
      if (message.type === 'ready') {
        resolve({
          tunnel: createTunnel(channel),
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
        })
      }
    }
    worker.postMessage(start)
  })
}
