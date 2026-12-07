import type { Browser } from '@playwright/test'

import { recordIceServers } from './turn-relay'

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
/**
 * The account's token, the room its phone was paired with, and the
 * computer's address on the church Wi-Fi as the pairing code gave it.
 */
export interface PhonePairing {
  token: string
  pairing: { relay: string; secret: string }
  computer: string
}

/**
 * The paired Church Hub app on an iPhone: its HTTP client (Tauri's) does
 * real requests. Away from the church Wi-Fi, `computer` is an address that
 * refuses; on it, the computer's LAN address.
 */
export async function openPairedPhone(
  browser: Browser,
  { token, pairing, computer }: PhonePairing,
  baseURL?: string,
) {
  const phone = await browser.newContext({
    ...(baseURL && { baseURL }),
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent: IPHONE_UA,
  })
  const app = await phone.newPage()
  await recordIceServers(app)
  await app.addInitScript(
    ({ computer, token, pairing }) => {
      localStorage.setItem('church-hub-api-url', computer)
      localStorage.setItem('church-hub-user-auth', token)
      localStorage.setItem('church-hub-remote-pairing', JSON.stringify(pairing))
      const requests = new Map<number, { url: string; init: RequestInit }>()
      const bodies = new Map<number, Uint8Array>()
      let nextRid = 1
      Object.assign(window, {
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label: 'main' },
            currentWebview: { windowLabel: 'main', label: 'main' },
          },
          transformCallback: () => 0,
          unregisterCallback: () => undefined,
          convertFileSrc: (path: string) => path,
          invoke: async (command: string, args?: Record<string, unknown>) => {
            if (command === 'plugin:http|fetch') {
              const config = args?.clientConfig as {
                url: string
                method: string
                headers: Array<[string, string]>
                data?: number[]
              }
              const rid = nextRid++
              // The app's HTTP client sends the session as a Cookie, which
              // a page's fetch may not set: it goes as the header the
              // server also reads (getAuthHeaders).
              const headers = config.headers.map(
                ([name, value]): [string, string] => {
                  const session = /^user_auth=(.+)$/.exec(value)
                  return name.toLowerCase() === 'cookie' && session
                    ? ['X-User-Auth', session[1]]
                    : [name, value]
                },
              )
              requests.set(rid, {
                url: config.url,
                init: {
                  method: config.method,
                  headers,
                  body: config.data ? new Uint8Array(config.data) : undefined,
                },
              })
              return rid
            }
            if (command === 'plugin:http|fetch_send') {
              const request = requests.get(args?.rid as number)
              if (!request) throw new Error('unknown request')
              const res = await fetch(request.url, request.init)
              const rid = nextRid++
              bodies.set(rid, new Uint8Array(await res.arrayBuffer()))
              const headers: Array<[string, string]> = []
              res.headers.forEach((value, key) => headers.push([key, value]))
              return {
                status: res.status,
                statusText: res.statusText,
                url: request.url,
                headers,
                rid,
              }
            }
            if (command === 'plugin:http|fetch_read_body') {
              // The plugin's body stream: chunks end in 0, the end is [1].
              const channel = args?.streamChannel as {
                onmessage: (chunk: Uint8Array) => void
              }
              const body = bodies.get(args?.rid as number) ?? new Uint8Array()
              channel.onmessage(Uint8Array.from([...body, 0]))
              channel.onmessage(Uint8Array.from([1]))
              return null
            }
            return null
          },
        },
      })
    },
    { computer, token, pairing },
  )
  await app.goto('/')
  return { phone, app }
}
