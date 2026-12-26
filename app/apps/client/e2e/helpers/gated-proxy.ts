import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { urlOnHost } from './url-on-host'

/**
 * The way from one computer to a service (`target`), which a spec can
 * close: that computer alone then has no internet, as far as the service
 * goes, while everyone else still reaches it.
 */
export class GatedProxy {
  isOpen = true
  private server: Server | undefined

  constructor(private readonly target: string) {}

  get url(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  async start(): Promise<void> {
    this.server = createServer((incoming, answer) => {
      if (!this.isOpen) {
        incoming.socket.destroy()
        return
      }
      const passed = request(
        urlOnHost(this.target, incoming.url),
        { method: incoming.method, headers: incoming.headers },
        (response) => {
          answer.writeHead(response.statusCode ?? 502, response.headers)
          response.pipe(answer)
        },
      )
      passed.on('error', () => answer.destroy())
      answer.on('close', () => passed.destroy())
      incoming.pipe(passed)
    })
    await new Promise<void>((listening) =>
      this.server?.listen(0, '127.0.0.1', listening),
    )
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise((closed) => this.server?.close(closed))
  }
}
