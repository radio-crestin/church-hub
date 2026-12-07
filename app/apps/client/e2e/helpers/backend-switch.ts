import { createServer, type Server, type ServerResponse } from 'node:http'

import { forwardRequest } from './forward-request'
import { freePort } from './free-port'

/**
 * How Church Hub's backend behaves for a spec:
 * - up: answers (passes every request on to the real service);
 * - down: nothing listens, so connections are refused;
 * - hang: accepts every request and never answers, the worst case;
 * - error: answers 503 to everything, a backend that is up but failing.
 */
export type BackendMode = 'up' | 'down' | 'hang' | 'error'

/**
 * Stands in front of churchhub-backend (sync service and signaling relay,
 * on one address like the real backend) so a spec can take it down, make it
 * hang or fail, and bring it back while the app runs. Point the server's
 * CHURCH_HUB_BACKEND_URL, CHURCH_HUB_SYNC_URL and CHURCH_HUB_SIGNALING_URL
 * at `url`.
 */
export class BackendSwitch {
  private server: Server | undefined
  private port = 0
  private mode: BackendMode = 'up'
  /** Requests held open while hanging. */
  private readonly held = new Set<ServerResponse>()

  constructor(private readonly serviceUrl: string) {}

  get url(): string {
    return `http://127.0.0.1:${this.port}`
  }

  async start(): Promise<void> {
    this.port = await freePort()
    await this.listen()
  }

  async set(mode: BackendMode): Promise<void> {
    if (mode === 'down') await this.close()
    else if (!this.server) await this.listen()
    this.mode = mode
  }

  async stop(): Promise<void> {
    for (const res of this.held) res.socket?.destroy()
    this.held.clear()
    await this.close()
  }

  private listen(): Promise<void> {
    const server = createServer((req, res) => {
      if (this.mode === 'hang') {
        this.held.add(res)
        res.on('close', () => this.held.delete(res))
        return
      }
      if (this.mode === 'error') {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Service unavailable' }))
        return
      }
      void forwardRequest(this.serviceUrl, req, res)
    })
    this.server = server
    return new Promise((resolve) =>
      server.listen(this.port, '127.0.0.1', resolve),
    )
  }

  private async close(): Promise<void> {
    const server = this.server
    this.server = undefined
    if (!server) return
    this.held.clear()
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}
