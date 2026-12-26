import type { Browser, Page } from '@playwright/test'

import { recordIceServers } from './turn-relay'

const PHONE = { width: 390, height: 844 }
export const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
export const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'

/**
 * The account's token, the room its phone was paired with, and the
 * computer's address on the church Wi-Fi as the pairing code gave it.
 */
export interface PhonePairing {
  token: string
  pairing: { relay: string; room: string }
  computer: string
}

/** How the phone app starts: paired or not, and from a tapped link or not. */
export interface PhoneApp {
  /** Absent: never paired, the app asks to connect. */
  pairing?: PhonePairing
  /** The hub link that started the app. */
  openedWith?: string
  /** A folder to film the phone's screen into (a task's demo video). */
  videoDir?: string
  /** What the phone says it is; an iPhone unless given. */
  userAgent?: string
}

/**
 * The shell's own commands the phone app may call
 * (app/tauri/capabilities/mobile.json); Tauri refuses every other one.
 */
const PHONE_COMMANDS = [
  'get_server_config',
  'get_pending_import',
  'clear_pending_import',
  'launch_link',
]

/** The commands the phone app asked for and was refused, since it loaded. */
export function refusedCommands(app: Page): Promise<string[]> {
  return app.evaluate(
    () =>
      (window as unknown as { __refusedCommands: string[] }).__refusedCommands,
  )
}

/** A hub link tapped while the app runs (`onOpenUrl`), as the phone hands it over. */
export async function tapAppLink(app: Page, link: string) {
  await app.evaluate((tapped) => {
    ;(
      window as unknown as { __tapAppLink: (link: string) => void }
    ).__tapAppLink(tapped)
  }, link)
}

/**
 * The paired Church Hub app on a phone: its HTTP client (Tauri's) does
 * real requests. Away from the church Wi-Fi, `computer` is an address that
 * refuses; on it, the computer's LAN address.
 */
export function openPairedPhone(
  browser: Browser,
  pairing: PhonePairing,
  baseURL?: string,
) {
  return openPhoneApp(browser, { pairing }, baseURL)
}

/**
 * The Church Hub app on a phone, its native side played here: Tauri's
 * HTTP client (real requests) and the app links (deep-link plugin).
 */
export async function openPhoneApp(
  browser: Browser,
  { pairing, openedWith, videoDir, userAgent = IPHONE_UA }: PhoneApp,
  baseURL?: string,
) {
  const phone = await browser.newContext({
    ...(baseURL && { baseURL }),
    ...(videoDir && { recordVideo: { dir: videoDir, size: PHONE } }),
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent,
  })
  const app = await phone.newPage()
  await recordIceServers(app)
  await app.addInitScript(
    ({ pairing, openedWith, phoneCommands }) => {
      // Paired once: what the app stores since (an invite's pairing, or
      // no computer after Cancel or a sign-out) stays.
      if (pairing && !localStorage.getItem('e2e-phone-paired')) {
        localStorage.setItem('e2e-phone-paired', '1')
        localStorage.setItem('church-hub-api-url', pairing.computer)
        localStorage.setItem('church-hub-user-auth', pairing.token)
        localStorage.setItem(
          'church-hub-remote-pairing',
          JSON.stringify(pairing.pairing),
        )
      }
      const requests = new Map<
        number,
        { url: string; init: RequestInit; abort: AbortController }
      >()
      const bodies = new Map<number, Uint8Array | null>()
      let nextRid = 1
      const callbacks = new Map<number, (payload: unknown) => void>()
      let nextCallback = 1
      const listeners = new Map<string, number[]>()
      // The phone answers with the last link it opened the app with, the
      // same after the app reloads.
      const LINK_KEY = 'phone-current-link'
      // An iPhone started by a link tells it through the app's own command
      // (tauri/src/launch_link), Android through the plugin.
      const isIphone = /iPhone/.test(navigator.userAgent)
      let currentLink =
        sessionStorage.getItem(LINK_KEY) ??
        (isIphone ? null : (openedWith ?? null))
      if (!isIphone) {
        // An older Android WebView (before Chrome 130) reads no host in an
        // address with a scheme of its own: `churchhub://host/x` has only
        // the path `//host/x`.
        const { host, pathname } = Object.getOwnPropertyDescriptors(
          URL.prototype,
        )
        const ownScheme = (url: URL) =>
          !/^(https?|wss?|blob|data):/.test(url.protocol)
        Object.defineProperties(URL.prototype, {
          host: {
            ...host,
            get(this: URL) {
              return ownScheme(this) ? '' : host.get?.call(this)
            },
          },
          pathname: {
            ...pathname,
            get(this: URL) {
              const path = pathname.get?.call(this)
              return ownScheme(this) ? `//${host.get?.call(this)}${path}` : path
            },
          },
        })
      }
      const refused: string[] = []
      Object.assign(window, {
        __refusedCommands: refused,
        __tapAppLink: (link: string) => {
          currentLink = link
          sessionStorage.setItem(LINK_KEY, link)
          for (const handler of listeners.get('deep-link://new-url') ?? []) {
            callbacks.get(handler)?.({
              event: 'deep-link://new-url',
              id: handler,
              payload: [link],
            })
          }
        },
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label: 'main' },
            currentWebview: { windowLabel: 'main', label: 'main' },
          },
          transformCallback: (callback: (payload: unknown) => void) => {
            const id = nextCallback++
            callbacks.set(id, callback)
            return id
          },
          unregisterCallback: (id: number) => callbacks.delete(id),
          convertFileSrc: (path: string) => path,
          invoke: async (command: string, args?: Record<string, unknown>) => {
            if (command === 'plugin:deep-link|get_current') {
              return currentLink ? [currentLink] : null
            }
            if (command === 'launch_link') {
              return isIphone ? (openedWith ?? null) : null
            }
            if (command === 'plugin:event|listen') {
              const event = args?.event as string
              const handler = args?.handler as number
              listeners.set(event, [...(listeners.get(event) ?? []), handler])
              return handler
            }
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
              const abort = new AbortController()
              requests.set(rid, {
                url: config.url,
                init: {
                  method: config.method,
                  headers,
                  body: config.data ? new Uint8Array(config.data) : undefined,
                  signal: abort.signal,
                },
                abort,
              })
              return rid
            }
            if (command === 'plugin:http|fetch_cancel') {
              const rid = args?.rid as number
              const request = requests.get(rid)
              // As Rust does: an answered request is gone from its table.
              if (!request) throw `The resource id ${rid} is invalid.`
              request.abort.abort()
              return null
            }
            if (command === 'plugin:http|fetch_send') {
              const request = requests.get(args?.rid as number)
              if (!request) throw new Error('unknown request')
              const res = await fetch(request.url, request.init)
              requests.delete(args?.rid as number)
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
              // As tauri-plugin-http's Rust side answers (2.5.5 on): one
              // chunk per call, ending in 0, then [1] once the body is read.
              // Never through a channel: a JS side expecting one hangs.
              const rid = args?.rid as number
              const body = bodies.get(rid)
              bodies.set(rid, null)
              return body ? Uint8Array.from([...body, 0]).buffer : [1]
            }
            if (command === 'plugin:http|fetch_cancel_body') {
              bodies.delete(args?.rid as number)
              return null
            }
            if (!command.includes(':') && !phoneCommands.includes(command)) {
              refused.push(command)
              throw `${command} not allowed. Permissions associated with this command: app-commands`
            }
            return null
          },
        },
      })
    },
    { pairing, openedWith, phoneCommands: PHONE_COMMANDS },
  )
  await app.goto('/')
  return { phone, app }
}
