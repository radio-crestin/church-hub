import { createServer, request as httpRequest } from 'node:http'
import type { AddressInfo } from 'node:net'

/** One request that went through the proxy, as it arrived. */
export interface ProxiedRequest {
  method: string
  path: string
  contentEncoding: string | null
  transferEncoding: string | null
  contentLength: string | null
  /** Body bytes as sent (compressed, when it is). */
  bytes: number
  status: number
}

export interface RecordingProxy {
  url: string
  requests: ProxiedRequest[]
  stop: () => Promise<void>
}

/**
 * Sits in front of a real service and passes every request through as it
 * streams, noting how its body was sent (encoding, chunked or not, size),
 * so a spec can see what the server uploads, not only what arrives.
 */
export async function startRecordingProxy(
  target: string,
): Promise<RecordingProxy> {
  const upstream = new URL(target)
  const requests: ProxiedRequest[] = []
  const server = createServer((req, res) => {
    const seen: ProxiedRequest = {
      method: req.method ?? 'GET',
      path: new URL(req.url ?? '/', 'http://x').pathname,
      contentEncoding: req.headers['content-encoding'] ?? null,
      transferEncoding: req.headers['transfer-encoding'] ?? null,
      contentLength: req.headers['content-length'] ?? null,
      bytes: 0,
      status: 0,
    }
    requests.push(seen)
    const forward = httpRequest(
      {
        host: upstream.hostname,
        port: upstream.port,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, host: upstream.host },
      },
      (answer) => {
        seen.status = answer.statusCode ?? 0
        res.writeHead(answer.statusCode ?? 502, answer.headers)
        answer.pipe(res)
      },
    )
    forward.on('error', () => res.destroy())
    req.on('data', (chunk: Buffer) => {
      seen.bytes += chunk.length
    })
    req.pipe(forward)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    stop: () =>
      new Promise((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}
