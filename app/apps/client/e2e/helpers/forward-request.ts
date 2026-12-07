import type { IncomingMessage, ServerResponse } from 'node:http'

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
 * headers, body, CORS included) and sends its answer back; a service that
 * can't be reached answers 502, as a reverse proxy in front of it would.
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
  let response: Response
  try {
    response = await fetch(`${serviceUrl}${req.url ?? '/'}`, {
      method: req.method,
      headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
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
  res.end(Buffer.from(await response.arrayBuffer()))
}
