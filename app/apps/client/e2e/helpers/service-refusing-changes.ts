import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * The sync service at `serviceUrl` for a device whose edits don't get there:
 * it reads the church as ever, and each send of its changes fails.
 */
export async function serviceRefusingChanges(serviceUrl: string) {
  const server = createServer((req, res) => {
    if (req.url?.endsWith('/changes')) {
      req.resume()
      res.writeHead(503).end()
      return
    }
    const { method, headers } = req
    const forwarded = request(
      `${serviceUrl}${req.url}`,
      { method, headers },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers)
        answer.pipe(res)
      },
    )
    forwarded.on('error', () => res.destroy())
    req.pipe(forwarded)
  })
  await new Promise<void>((ready) => {
    server.listen(0, '127.0.0.1', ready)
  })
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
