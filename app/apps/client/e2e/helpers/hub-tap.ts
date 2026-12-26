import {
  createServer,
  type IncomingMessage,
  request,
  type Server,
  type ServerResponse,
} from 'node:http'
import type { AddressInfo } from 'node:net'

import { urlOnHost } from './url-on-host'

const FILES = '/cdn/releases/files/'
const nameOf = (req: IncomingMessage) =>
  (req.url ?? '').split('?')[0]?.split('/').at(-1) ?? ''

/**
 * Between an app and the spec's hub, as Cloudflare is: passes every request
 * on, keeps the name of each file downloaded, and can refuse one or hold it
 * back.
 */
export class HubTap {
  /** The files asked for, in order; not the fixed addresses that lead to them. */
  readonly asked: string[] = []
  /** The status to answer with instead of a file, by its name. */
  readonly statuses = new Map<string, number>()
  /** The files whose name matches wait for `release()`. */
  holdBack: RegExp | null = null
  private readonly held: (() => void)[] = []
  private server: Server | undefined

  constructor(private readonly hub: string) {}

  async start(): Promise<void> {
    this.server = createServer((req, res) => this.answer(req, res))
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
  }

  get url(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  private answer(req: IncomingMessage, res: ServerResponse) {
    const name = nameOf(req)
    if (req.url?.startsWith(FILES)) this.asked.push(name)
    const status = this.statuses.get(name)
    if (status) {
      res.writeHead(status).end()
      return
    }
    const pass = () => {
      const { method, headers } = req
      const onward = request(urlOnHost(this.hub, req.url), {
        method,
        headers,
      })
      onward.on('response', (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers)
        answer.pipe(res)
      })
      onward.on('error', () => res.writeHead(502).end())
      onward.end()
    }
    if (this.holdBack?.test(name)) this.held.push(pass)
    else pass()
  }

  /** Answers what was held back, and holds nothing from now on. */
  release(): void {
    this.holdBack = null
    for (const pass of this.held.splice(0)) pass()
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise<void>((resolve) => this.server?.close(() => resolve()))
  }
}
