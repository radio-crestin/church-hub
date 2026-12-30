import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'

import { asEncryptedLan, lanLookup } from './lan-address'
import { trustingAgent } from './trusted-computer'

/**
 * A request with full control of its headers (Host, Origin, Sec-Fetch-*),
 * which browser-style clients refuse to set. Reaches the LAN stand-in's name
 * too (lanLookup). Each on a socket of its own (no agent, or a new one):
 * Node 24.22's keep-alive agent hands a request that says `connection: close`
 * a pooled socket the server already closed, so every second one hangs up
 * unanswered.
 * To the LAN stand-in it goes over https, as another device's program does:
 * the open address refuses everything but the door's answers (`open`).
 */

export interface RawResponse {
  status: number
  headers: Record<string, string | string[] | undefined>
  body: string
}

export async function rawRequest(
  baseURL: string,
  path: string,
  options: {
    method?: string
    headers?: Record<string, string>
    body?: string | Buffer
    /** To the LAN stand-in with no encryption, as nothing of ours does. */
    open?: boolean
  } = {},
): Promise<RawResponse> {
  const base = options.open ? baseURL : await asEncryptedLan(baseURL)
  const url = new URL(path, base)
  const isEncrypted = url.protocol === 'https:'
  const send = isEncrypted ? httpsRequest : httpRequest
  return new Promise((resolve, reject) => {
    const req = send(
      {
        agent: isEncrypted ? trustingAgent(url) : false,
        host: url.hostname,
        port: url.port,
        lookup: lanLookup,
        path: url.pathname + url.search,
        method: options.method ?? 'GET',
        headers: {
          // Node adds none for a DELETE, and Bun 1.4.2 answers such a body 400.
          ...(options.body && {
            'Content-Length': String(Buffer.byteLength(options.body)),
          }),
          ...options.headers,
        },
      },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          body += chunk
        })
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body }),
        )
      },
    )
    req.on('error', reject)
    if (options.body) req.write(options.body)
    req.end()
  })
}
