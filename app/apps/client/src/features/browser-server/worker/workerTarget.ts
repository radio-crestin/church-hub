import { needsChurchPc, needsChurchPcResponse } from './pcOnlyRoutes'
import { runAsRequest } from '../../../../../server/src/db/actingUser'
import type { FetchServer } from '../../../../../server/src/http/fetchServer'
import type {
  TunnelSocket,
  TunnelTarget,
} from '../../../../../server/src/service/remote-access/tunnelSession'
import { trackRequest } from '../../../../../server/src/utils/requestPriority'
import {
  handleWebSocketClose,
  handleWebSocketMessage,
  handleWebSocketOpen,
  type WebSocketData,
} from '../../../../../server/src/websocket'

type HandleRequest = (req: Request, server: FetchServer) => Promise<Response>

/**
 * A church PC route the demo's stand-ins answer themselves (its OBS and
 * YouTube, demo/startDemoStandIns); null: not one of theirs.
 */
export type StandIn = (url: URL, init: RequestInit) => Promise<Response> | null

/**
 * Where the server sees its requests come from: this machine. The page is
 * this device's own app, its only client, as the desktop app's windows are
 * the PC's: what the PC keeps to its own machine (sync, settings) is the
 * device's here.
 */
const ORIGIN = 'http://localhost'
const PEER = { address: '127.0.0.1', family: 'IPv4' as const, port: 0 }

/**
 * The request as the server reads it. A browser drops a Request's Host
 * header (a forbidden name), which the server checks to tell this machine
 * from the LAN: it is put back on the request's own headers.
 */
function toServerRequest(url: URL | string, init?: RequestInit): Request {
  const request = new Request(url, init)
  const headers = new Headers(request.headers)
  headers.set('Host', new URL(request.url).host)
  return Object.defineProperty(request, 'headers', { value: headers })
}

/**
 * A WebSocket from the page to the server in this worker: opening it runs
 * the server's `/ws` route, whose upgrade hands the server a socket that
 * writes back here; the server's handlers do the rest, as on the PC.
 */
class WorkerSocket implements TunnelSocket {
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  private serverSide: { data: WebSocketData } | null = null
  private closed = false

  constructor(url: URL, handleRequest: HandleRequest) {
    const server = {
      port: 0,
      requestIP: () => PEER,
      upgrade: (_req: Request, options?: { data?: WebSocketData }) => {
        this.serverSide = this.connect(options?.data ?? { clientId: '' })
        return true
      },
    } as unknown as FetchServer
    void handleRequest(toServerRequest(url.href.replace(/^ws/, 'http')), server)
      .then(() => {
        if (!this.serverSide) return this.end()
        handleWebSocketOpen(this.serverSide as never)
        this.onopen?.()
      })
      .catch(() => this.end())
  }

  private connect(data: WebSocketData) {
    return {
      data,
      readyState: 1,
      send: (message: string) => {
        if (!this.closed) this.onmessage?.({ data: message })
      },
      close: () => this.close(),
      // The page is in this browser: nothing waits for it.
      getBufferedAmount: () => 0,
    }
  }

  send(data: string): void {
    if (this.serverSide && !this.closed) {
      handleWebSocketMessage(this.serverSide as never, data)
    }
  }

  close(): void {
    if (this.closed) return
    if (this.serverSide) handleWebSocketClose(this.serverSide as never)
    this.end()
  }

  private end(): void {
    this.closed = true
    this.onclose?.()
  }
}

/**
 * Where the page's tunnel replays in this worker: the server's own fetch
 * handler, each request as the server runs it (its own acting user), and
 * the routes only the church PC has refused first. Gallery files come from
 * the church's bucket (the server redirects there: no copy is kept in this
 * browser). Each
 * request counts as in flight until answered: background work (a first
 * sync, the Bible's seed) waits for it (requestPriority); `answer` wraps
 * each (answerDurably: what it wrote is on storage before it answers);
 * `pcOnly` says which routes are refused (the demo's: needsChurchPcInDemo),
 * after the demo's `standIn` has answered its own.
 */
export function workerTarget(
  handleRequest: HandleRequest,
  answer: <T>(request: () => Promise<T>) => Promise<T> = (request) => request(),
  pcOnly: (pathname: string, method: string) => boolean = needsChurchPc,
  standIn?: StandIn,
): TunnelTarget {
  const server = {
    port: 0,
    requestIP: () => PEER,
    upgrade: () => false,
  } as unknown as FetchServer
  return {
    origin: ORIGIN,
    fetch: async (url, init) => {
      const standInAnswer = standIn?.(url, init)
      if (standInAnswer) return standInAnswer
      if (pcOnly(url.pathname, init.method ?? 'GET')) {
        return needsChurchPcResponse()
      }
      // Counted, so background work (a first sync) waits for it.
      return trackRequest(() =>
        answer(() =>
          runAsRequest(() => handleRequest(toServerRequest(url, init), server)),
        ),
      )
    },
    openSocket: (url) => new WorkerSocket(url, handleRequest),
  }
}
