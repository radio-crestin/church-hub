import type { IncomingMessage, ServerResponse } from 'node:http'

import { urlOnHost } from './url-on-host'

/** Headers of this connection only; the body is passed on whole. */
const HOP_BY_HOP = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-length',
])

/**
 * Passes one request on to the service at `serviceUrl` as it came (method,
 * headers, body, CORS included) and streams its answer back as it comes, so
 * event streams (the live state, shared screens) pass too; a service that
 * can't be reached answers 502, as a reverse proxy in front of it would. An
 * answer the service cuts (a restart) is cut here too, and a client that
 * leaves stops the request to the service.
 */
export async function forwardRequest(
  serviceUrl: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === 'string' && !HOP_BY_HOP.has(name)) {
      headers.set(name, value)
    }
  }
  const upstream = new AbortController()
  res.on('close', () => upstream.abort())
  let response: Response
  try {
    response = await fetch(urlOnHost(serviceUrl, req.url), {
      method: req.method,
      headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
      signal: upstream.signal,
    })
  } catch {
    res.writeHead(502, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Bad gateway' }))
    return
  }
  const out: Record<string, string> = {}
  response.headers.forEach((value, name) => {
    if (name !== 'content-encoding' && name !== 'content-length') {
      out[name] = value
    }
  })
  res.writeHead(response.status, out)
  const reader = response.body?.getReader()
  try {
    while (reader) {
      const { value, done } = await reader.read()
      if (done) break
      res.write(value)
    }
    res.end()
  } catch {
    res.destroy()
  }
}
