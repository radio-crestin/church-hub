import { getStoredUserToken } from '~/service/api-url'
import type { Tunnel } from './createTunnel'
import { TunnelWebSocket } from './TunnelWebSocket'
import { tunnelFetch } from './tunnelFetch'
import { isTunnelOpen, onTunnelOpened, setTunnelOpen } from './tunnelState'

/** The tunnel the page's traffic to the computer goes through now. */
let current: { tunnel: Tunnel; apiOrigin: string } | null = null

/**
 * Whether this page reaches the computer through a tunnel, dropped for the
 * moment or not: then only its fetch and WebSocket get there, never an
 * address the browser itself would open (an iframe's, a link's).
 */
export const goesThroughTunnel = (): boolean => current !== null

/** Whether the page's traffic goes through `tunnel`, not one that came after it. */
export const isTunnelInUse = (tunnel: Tunnel): boolean =>
  current?.tunnel === tunnel

/** How long a request waits for a tunnel that dropped to be back. */
const BACK_WITHIN_MS = 10_000

/** Resolves once a tunnel is open, or after BACK_WITHIN_MS. */
function tunnelBack(): Promise<void> {
  if (isTunnelOpen()) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      stop()
      resolve()
    }
    const timer = setTimeout(done, BACK_WITHIN_MS)
    const stop = onTunnelOpened(done)
  })
}

/**
 * A request over whichever tunnel is open: one made while it is down (a
 * Wi-Fi drop, the computer restarting) waits a moment for the next, and a
 * read cut off by the drop is asked again, so the app sees no failure. A
 * change cut off is not sent twice: the computer may have made it.
 */
async function fetchAcrossDrops(
  tunnelNow: () => Tunnel,
  request: Request,
): Promise<Response> {
  const token = getStoredUserToken()
  await tunnelBack()
  const response = await tunnelFetch(tunnelNow(), request.clone(), token)
  const onlyReads = request.method === 'GET' || request.method === 'HEAD'
  if (response.status !== 503 || isTunnelOpen() || !onlyReads) return response
  await tunnelBack()
  return tunnelFetch(tunnelNow(), request, token)
}

/** Points the page's fetch and WebSocket at `current` (once per page). */
function patchFetchAndWebSocket() {
  const originalFetch = window.fetch.bind(window)
  const OriginalWebSocket = window.WebSocket
  const target = (url: string | URL, protocol: 'http' | 'ws') => {
    if (!current) return null
    const origin = current.apiOrigin.replace(/^http/, protocol)
    return new URL(url).origin === origin ? current.tunnel : null
  }

  const tunneledFetch = (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const request = new Request(input, init)
    const tunnel = target(request.url, 'http')
    if (!tunnel) return originalFetch(input, init)
    return fetchAcrossDrops(
      () => target(request.url, 'http') ?? tunnel,
      request,
    )
  }
  window.fetch = Object.assign(tunneledFetch, { preconnect: () => {} })

  window.WebSocket = class extends OriginalWebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      const tunnel = target(url, 'ws')
      if (tunnel) {
        return new TunnelWebSocket(String(url), tunnel) as unknown as WebSocket
      }
      super(url, protocols)
    }
  } as typeof WebSocket
}

/**
 * From now on, the page's fetch and WebSocket to the computer's address
 * (`apiOrigin`) go over the tunnel; every other address is untouched. Called
 * again (a new tunnel after the last one closed), it swaps the tunnel in.
 */
export function installTunnel(tunnel: Tunnel, apiOrigin: string) {
  if (!current) patchFetchAndWebSocket()
  current = { tunnel, apiOrigin }
  setTunnelOpen(true)
}
