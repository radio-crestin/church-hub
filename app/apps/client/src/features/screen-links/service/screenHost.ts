import { onServerChange } from '~/features/app-runtime/service/serverChange'
import {
  answerForTabs,
  askServerTab,
  type BrowserServer,
} from '~/features/browser-server'
import {
  fetchIceServers,
  relayFetch,
  tunnelFetch,
} from '~/features/remote-access'
import { createLogger } from '~/utils/logger'
import { answerScreenOffer, type ScreenPeers } from './answerScreenOffer'
import { hostedRoomId, newHostKey } from './hostedRoomId'

const logger = createLogger('screen-links')

/**
 * The relay holds the request for offers until a device leaves one, or up
 * to this; the room then asks again at once (as the PC's rooms do,
 * startSignalingRelay.ts).
 */
const HOLD_SECONDS = 25
/** A relay that can't hold the request is asked this often. */
const POLL_MS = 2000
/** A held answer sooner than this with no offer is taken as not held. */
const SHORTEST_HOLD_MS = 1000
/** While the relay fails it is asked less and less often, down to this. */
const MAX_RETRY_MS = 30_000
/** The relay forgets a room after an hour: registered again before. */
const REGISTER_MS = 30 * 60 * 1000
/**
 * How often the room checks it still has links. A revoked link's device
 * reaches the room once more, to hear it was revoked.
 */
const LINKS_CHECK_MS = 5 * 60 * 1000
/** Lets the channels' close reach the devices before the connections go. */
const CLOSE_GRACE_MS = 1000

interface Host {
  server: BrowserServer
  relay: string
  churchId: string
  pcRoom: string | null
  peers: ScreenPeers
  /** Set while the room is open. */
  stop: (() => Promise<void>) | null
}

let host: Host | null = null
/** The church's server runs in this browser: its tab hosts the links. */
let hostedInBrowser = false
// The app is on the church computer now: it hosts them.
onServerChange({
  forget: () => {
    hostedInBrowser = false
  },
})

/** This phone's host key for its church, kept so a reload keeps its room. */
function hostKey(churchId: string): string {
  const name = `church-hub-screen-host-key:${churchId}`
  const key = localStorage.getItem(name) ?? newHostKey()
  localStorage.setItem(name, key)
  return key
}

/** Whether the church has screen links that still stand. */
async function hasScreenLinks({ server }: Host): Promise<boolean> {
  const response = await tunnelFetch(
    server.tunnel,
    new Request('http://church-pc.invalid/api/screen-links'),
    server.userToken,
  )
  if (!response.ok) return false
  const { data } = (await response.json()) as { data: unknown[] }
  return data.length > 0
}

/** Opens the room on the relay and answers its offers; returns its closer. */
function openRoom(current: Host, key: string, room: string) {
  const authorization = { authorization: `Bearer ${key}` }
  const post = (path: string, body: unknown) =>
    relayFetch(`${current.relay}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authorization },
      body: JSON.stringify(body),
    })

  const register = async () => {
    const response = await post('/signal/register', { secret: room })
    if (!response.ok) logger.warn(`Room refused (${response.status})`)
  }
  const closeWithoutLinks = async () => {
    if (await hasScreenLinks(current)) return
    logger.info('No screen links stand: the room closes')
    await stopHostingScreens()
  }

  // Closing the room ends a held request at once.
  const closing = new AbortController()
  const heldRequest = () => {
    const deadline = new AbortController()
    const timer = setTimeout(
      () => deadline.abort(),
      HOLD_SECONDS * 1000 + 10_000,
    )
    const close = () => deadline.abort()
    closing.signal.addEventListener('abort', close)
    return {
      signal: deadline.signal,
      done: () => {
        clearTimeout(timer)
        closing.signal.removeEventListener('abort', close)
      },
    }
  }

  /** Answers the offers; returns whether the relay held the request. */
  const answerOffers = async () => {
    const asked = Date.now()
    const request = heldRequest()
    try {
      const response = await relayFetch(
        `${current.relay}/signal/${room}/offers?wait=${HOLD_SECONDS}`,
        { headers: authorization, signal: request.signal },
      )
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const { offers, held, registered } = (await response.json()) as {
        offers?: Array<{ sessionId: string; offer: string }>
        held?: boolean
        registered?: boolean
      }
      // The relay restarted and forgot the room: opened again.
      if (registered === false) await register()
      for (const { sessionId, offer } of offers ?? []) {
        const answer = await answerScreenOffer(
          offer,
          current.server,
          current.peers,
          await fetchIceServers(current.relay, room, key),
        )
        await post(`/signal/${room}/answer`, { sessionId, answer })
      }
      return (
        held === true &&
        (!!offers?.length || Date.now() - asked >= SHORTEST_HOLD_MS)
      )
    } finally {
      request.done()
    }
  }

  let failures = 0
  let pollTimer: ReturnType<typeof setTimeout> | undefined
  const askAfter = (ms: number) => {
    if (!closing.signal.aborted) pollTimer = setTimeout(() => void ask(), ms)
  }
  const ask = async () => {
    try {
      const again = await answerOffers()
      failures = 0
      askAfter(again ? 0 : POLL_MS)
    } catch (error) {
      if (closing.signal.aborted) return
      failures++
      if (failures === 1) logger.warn('Screen offers not answered', error)
      askAfter(Math.min(POLL_MS * 2 ** (failures - 1), MAX_RETRY_MS))
    }
  }

  const timers = [
    setInterval(() => void register(), REGISTER_MS),
    setInterval(() => void closeWithoutLinks(), LINKS_CHECK_MS),
  ]
  const registered = post('/signal/register', { secret: room })
  void registered.then(
    () => ask(),
    () => ask(),
  )
  return {
    registered,
    stop: async () => {
      for (const timer of timers) clearInterval(timer)
      clearTimeout(pollTimer)
      closing.abort()
      await post('/signal/unregister', { secret: room }).catch((error) =>
        logger.warn('Room not closed on the relay', error),
      )
    },
  }
}

interface HostedAt {
  relay: string
  room: string
  pcRoom: string | null
}

/**
 * The phone running the church's server (T-175) hosts its screen links
 * (T-214): it keeps a room open on the relay while any link stands, and
 * answers the devices that open one; the browser's other tabs of the
 * church have it host theirs. Called once the server is up in this tab.
 */
export async function startScreenHost(
  server: BrowserServer,
  church: { relay: string; churchId: string; pcRoom: string | null },
): Promise<void> {
  host = { server, ...church, peers: new Map(), stop: null }
  answerForTabs('hostScreens', hostScreens)
  answerForTabs('disconnectScreens', disconnectScreens)
  if (await hasScreenLinks(host)) await hostScreens()
}

/** Another tab takes the church's server over: it hosts the links from now on. */
export async function stopScreenHost(): Promise<void> {
  await stopHostingScreens()
  host = null
}

/** Set as a tab uses the church's server running in this browser. */
export function hostScreensInBrowser(): void {
  hostedInBrowser = true
}

/**
 * Whether this page's links are hosted by the browser (this tab, or the
 * one running the church's server), not the church PC.
 */
export const canHostScreens = () => hostedInBrowser

/**
 * Opens the room (a link was just made); resolves once the relay has it.
 * Returns where devices reach it, for the link. The tab running the
 * church's server opens it.
 */
export async function hostScreens(): Promise<HostedAt> {
  if (!host) return askServerTab<HostedAt>('hostScreens')
  const key = hostKey(host.churchId)
  const room = await hostedRoomId(key)
  if (!host.stop) {
    const opened = openRoom(host, key, room)
    host.stop = opened.stop
    const response = await opened.registered
    if (!response.ok)
      throw new Error(`The relay refused the room (${response.status})`)
    logger.info('Screen room open')
  }
  return { relay: host.relay, room, pcRoom: host.pcRoom }
}

/**
 * Cuts every device showing a screen through this phone (a link was
 * revoked): those whose link still stands connect again.
 */
export function disconnectScreens(): void {
  if (!host) {
    void askServerTab('disconnectScreens').catch((error) =>
      logger.warn('Screens not disconnected', error),
    )
    return
  }
  // Closing the channels first tells the device at once; the connection
  // alone ends only when its ICE times out, the slide still showing.
  for (const [pc, channels] of host?.peers ?? []) {
    for (const channel of channels) channel.close()
    setTimeout(() => pc.close(), CLOSE_GRACE_MS)
  }
  host?.peers.clear()
}

/** Closes the room (no link stands any more). */
export async function stopHostingScreens(): Promise<void> {
  if (!host) return
  disconnectScreens()
  await host.stop?.()
  host.stop = null
}
