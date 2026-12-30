import { type Agent, request } from 'node:http'
import { Readable } from 'node:stream'

import type { TunnelRequest } from './tunnelSession'

/** The answers that come without a body: a Response takes none for them. */
const BODILESS = new Set([204, 205, 304])

/**
 * One device's request to this server. Not through `fetch`: Bun has 256 of
 * those under way at once for the whole server, so one device that asked for
 * files and took none kept every other one, and the server's own calls out,
 * from being answered.
 *
 * `agent` is the device's own: a connection is kept for its next request and
 * never carries another device's. And the length of a body is always said,
 * which node:http in Bun leaves out for a DELETE: what follows would be read
 * as the next request.
 */
export function askServer(
  agent: Agent,
  url: URL,
  { method, headers, body, signal }: TunnelRequest,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const asked = request(url, { method, agent }, (answer) => {
      const status = answer.statusCode ?? 502
      const isBodiless = BODILESS.has(status)
      if (isBodiless) answer.resume()
      // Not taken to its end: its connection is of no more use.
      answer.on('close', () => {
        if (!answer.complete) asked.destroy()
      })
      const { rawHeaders } = answer
      resolve(
        new Response(
          isBodiless ? null : (Readable.toWeb(answer) as unknown as BodyInit),
          {
            status,
            headers: rawHeaders.flatMap((name, at) =>
              at % 2 ? [] : [[name, rawHeaders[at + 1] ?? '']],
            ) as Array<[string, string]>,
          },
        ),
      )
    })
    asked.on('error', reject)
    // Bun says no error for a request stopped before its answer: said here.
    const stop = (error: unknown) => {
      asked.destroy()
      reject(error)
    }
    const onAbort = () => stop(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    asked.on('close', () => signal.removeEventListener('abort', onAbort))
    try {
      for (const [name, value] of headers) asked.appendHeader(name, value)
    } catch (error) {
      stop(error)
      return
    }
    if (body instanceof ReadableStream) {
      asked.setHeader('Transfer-Encoding', 'chunked')
      Readable.fromWeb(body as never)
        .on('error', stop)
        .pipe(asked)
    } else {
      if (body) asked.setHeader('Content-Length', body.byteLength)
      asked.end(body)
    }
  })
}
