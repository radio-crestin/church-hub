import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * A network that lets no https request out: a process's HTTPS_PROXY that
 * refuses every host, and keeps which ones it was asked for.
 */
export class RefusingProxy {
  readonly asked: string[] = []
  url = ''
  private server: Server | undefined

  async start() {
    this.server = createServer((_req, res) => res.writeHead(403).end())
    this.server.on('connect', (req, socket) => {
      this.asked.push(req.url?.replace(/:\d+$/, '') ?? '')
      // Refused, the asker may hang up first.
      socket.on('error', () => {})
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    })
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
    const { port } = this.server.address() as AddressInfo
    this.url = `http://127.0.0.1:${port}`
  }

  stop() {
    this.server?.closeAllConnections()
    this.server?.close()
  }
}
