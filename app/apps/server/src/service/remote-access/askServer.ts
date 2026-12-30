import { Agent, request } from 'node:http'
import { Readable } from 'node:stream'

import type { TunnelRequest } from './tunnelSession'

/** The connections kept for the next requests, as `fetch` would. */
const agent = new Agent({ keepAlive: true, maxFreeSockets: 32 })

/** The answers that come without a body: a Response takes none for them. */
const BODILESS = new Set([204, 205, 304])

/**
 * One device's request to this server. Not through `fetch`: Bun has 256 of
 * those under way at once for the whole server, so one device that asked for
 * files and took none kept every other one, and the server's own calls out,
 * from being answered.
 */
export function askServer(
  url: URL,
  { method, headers, body, signal }: TunnelRequest,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const asked = request(url, { method, agent }, (answer) => {
      const status = answer.statusCode ?? 502
      const isBodiless = BODILESS.has(status)
      if (isBodiless) answer.resume()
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
    const stop = () => {
      asked.destroy()
      reject(signal.reason)
    }
    signal.addEventListener('abort', stop, { once: true })
    asked.on('close', () => signal.removeEventListener('abort', stop))
    for (const [name, value] of headers) asked.appendHeader(name, value)
    if (body instanceof ReadableStream) {
      const upload = Readable.fromWeb(body as never)
      upload.on('error', (error) => {
        asked.destroy()
        reject(error)
      })
      upload.pipe(asked)
    } else {
      asked.end(body)
    }
  })
}
