import {
  createServer,
  type IncomingMessage,
  request,
  type Server,
  type ServerResponse,
} from 'node:http'
import { type AddressInfo, connect, type Socket } from 'node:net'
import { type Duplex, Transform, type TransformCallback } from 'node:stream'

/**
 * A phone's slow link for a browser context (its `proxy`): every request,
 * the page's and its workers' alike, goes through this forward proxy, which
 * holds each answer back by the link's latency and shares one download and
 * one upload rate between all of them, as one cellular link does. DevTools'
 * network emulation leaves a page's Web Workers at full speed, the web
 * app's server among them. https goes through it as a tunnel (CONNECT),
 * one per connection: HTTP/2's requests share it, each still a round trip
 * (half the latency each way), all at once as on a real link.
 */
export interface LinkProfile {
  /** Added before each answer starts (a round trip). */
  latencyMs: number
  downloadBytesPerSecond: number
  uploadBytesPerSecond: number
}

/** Chrome DevTools' "Slow 4G": its per-request latency and rates. */
export const SLOW_4G: LinkProfile = {
  latencyMs: 563,
  downloadBytesPerSecond: 180_000,
  uploadBytesPerSecond: 84_375,
}

const TICK_MS = 20

/** One request through the link: when it went, and its answer's bytes as they reached the browser. */
export interface LinkRequest {
  url: string
  startedAt: number
  delivered: { at: number; bytes: number }[]
}

/** Notes each chunk of an answer as it reaches the browser. */
function recordDelivery(request: LinkRequest): Transform {
  return new Transform({
    transform: (chunk: Buffer, _encoding, done: TransformCallback) => {
      request.delivered.push({ at: Date.now(), bytes: chunk.length })
      done(null, chunk)
    },
  })
}

/** Holds each chunk back `ms()`, in order: a link's delay, not its rate. */
function delayed(ms: () => number): Transform {
  let waiting = 0
  let flushed: (() => void) | null = null
  return new Transform({
    transform(this: Transform, chunk: Buffer, _encoding, done) {
      waiting++
      setTimeout(() => {
        this.push(chunk)
        waiting--
        if (waiting === 0) flushed?.()
      }, ms())
      done()
    },
    flush(done) {
      if (waiting === 0) done()
      else flushed = done
    },
  })
}

/** One direction of the link: chunks wait their turn at its rate. */
class Pipe {
  private freeAt = 0
  constructor(
    private readonly bytesPerSecond: number,
    private readonly slow: () => boolean,
  ) {}

  /** Ms until `bytes` have gone through, after what is queued already. */
  delayFor(bytes: number): number {
    if (!this.slow()) return 0
    const now = Date.now()
    this.freeAt =
      Math.max(this.freeAt, now) + (bytes / this.bytesPerSecond) * 1000
    return Math.max(0, this.freeAt - now - TICK_MS)
  }

  throttle(): Transform {
    return new Transform({
      transform: (chunk: Buffer, _encoding, done: TransformCallback) => {
        setTimeout(() => done(null, chunk), this.delayFor(chunk.length))
      },
    })
  }
}

export class SlowNetwork {
  /** Off, the proxy forwards at full speed (signing in before the measure). */
  slow = false
  /** Bytes answered so far, every request's (the page's and its workers'). */
  downloadedBytes = 0
  /** Requests sent through the link so far. */
  requestCount = 0
  /** Every request through the link, in order (the boot measurements). */
  readonly requests: LinkRequest[] = []
  private server: Server | undefined
  private readonly tunnels = new Set<Socket | Duplex>()
  private readonly down: Pipe
  private readonly up: Pipe

  constructor(private readonly profile: LinkProfile = SLOW_4G) {
    this.down = new Pipe(profile.downloadBytesPerSecond, () => this.slow)
    this.up = new Pipe(profile.uploadBytesPerSecond, () => this.slow)
  }

  /** The proxy's address, for a context's `proxy.server`. */
  url = ''

  async start(): Promise<void> {
    this.server = createServer((req, res) => this.forward(req, res))
    this.server.on('connect', (req, client: Duplex, head: Buffer) =>
      this.tunnel(req, client, head),
    )
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  private forward(req: IncomingMessage, res: ServerResponse): void {
    this.requestCount++
    const sent: LinkRequest = {
      url: req.url ?? '/',
      startedAt: Date.now(),
      delivered: [],
    }
    this.requests.push(sent)
    const target = new URL(sent.url)
    const outgoing = request(
      {
        host: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method: req.method,
        headers: req.headers,
      },
      (answer) => {
        setTimeout(
          () => {
            res.writeHead(answer.statusCode ?? 502, answer.headers)
            answer.on('data', (chunk: Buffer) => {
              this.downloadedBytes += chunk.length
            })
            answer
              .pipe(this.down.throttle())
              .pipe(recordDelivery(sent))
              .pipe(res)
          },
          this.slow ? this.profile.latencyMs : 0,
        )
      },
    )
    outgoing.on('error', () => {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    })
    req.pipe(this.up.throttle()).pipe(outgoing)
  }

  /** An https connection: its bytes both ways, delayed and at the link's rates. */
  private tunnel(req: IncomingMessage, client: Duplex, head: Buffer): void {
    this.requestCount++
    const sent: LinkRequest = {
      url: `https://${req.url}`,
      startedAt: Date.now(),
      delivered: [],
    }
    this.requests.push(sent)
    const { hostname, port } = new URL(sent.url)
    const target = connect(Number(port), hostname)
    for (const end of [client, target]) {
      this.tunnels.add(end)
      end.on('close', () => this.tunnels.delete(end))
      end.on('error', () => {
        client.destroy()
        target.destroy()
      })
    }
    const halfTrip = () => (this.slow ? this.profile.latencyMs / 2 : 0)
    target.once('connect', () => {
      setTimeout(
        () => {
          client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
          if (head.length > 0) target.write(head)
          target.on('data', (chunk: Buffer) => {
            this.downloadedBytes += chunk.length
          })
          target
            .pipe(this.down.throttle())
            .pipe(delayed(halfTrip))
            .pipe(recordDelivery(sent))
            .pipe(client)
          client.pipe(delayed(halfTrip)).pipe(this.up.throttle()).pipe(target)
        },
        this.slow ? this.profile.latencyMs : 0,
      )
    })
  }

  async stop(): Promise<void> {
    const server = this.server
    this.server = undefined
    if (!server) return
    for (const end of this.tunnels) end.destroy()
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}
