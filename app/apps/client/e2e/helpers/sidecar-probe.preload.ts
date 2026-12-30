/**
 * Loaded into a spec's sidecar (`bun --preload`, ExtraServer's `preload`),
 * never part of the app. It counts the outbound fetches, node:http requests
 * and WebSockets the sidecar makes and starts sidecar-probe.worker.ts, which writes them with
 * the process's CPU time and memory (heldMemoryMb) to SIDECAR_PROBE_FILE
 * every second: the resource budgets spec needs no /proc and no ps on macOS,
 * Windows and Linux.
 */
import http from 'node:http'

if (!process.env.SIDECAR_PROBE_FILE) {
  throw new Error('sidecar-probe.preload needs SIDECAR_PROBE_FILE')
}

const sampler = new Worker(
  new URL('./sidecar-probe.worker.ts', import.meta.url),
)
// Bun's Worker can unref (the DOM type can't): it never holds the sidecar open.
;(sampler as Worker & { unref(): void }).unref()

const outbound: Record<string, number> = {}
const count = (key: string) => {
  outbound[key] = (outbound[key] ?? 0) + 1
  sampler.postMessage(outbound)
}

const realFetch = globalThis.fetch
globalThis.fetch = Object.assign(
  (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    count(`fetch ${url.host}`)
    return realFetch(input, init)
  },
  realFetch,
)

// Every node:http request goes through its agent, however it was imported.
type AddRequest = (
  request: http.ClientRequest,
  options: { host: string; port: number },
) => void
const agents = http.Agent.prototype as unknown as { addRequest: AddRequest }
const realAddRequest = agents.addRequest
agents.addRequest = function (request, options) {
  count(`http ${options.host}:${options.port}`)
  realAddRequest.call(this, request, options)
}

const RealWebSocket = globalThis.WebSocket
globalThis.WebSocket = class extends RealWebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols)
    const host = new URL(String(url)).host
    count(`ws ${host} open`)
    this.addEventListener('message', () => count(`ws ${host} in`))
  }

  override send(data: Parameters<WebSocket['send']>[0]) {
    count(`ws ${new URL(this.url).host} out`)
    super.send(data)
  }
} as typeof WebSocket
