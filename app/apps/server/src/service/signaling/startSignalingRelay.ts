import { fetchIceServers, type RoomIceServers } from './fetchIceServers'
import { getSignalingRelayUrls } from './getSignalingRelayUrls'
import { ICE_SERVERS, type IceServer } from './iceServers'
import { getSignalingBaseUrl } from './signalingBaseUrl'
import { log } from '../../utils/fileLogger'
import { createLogger } from '../../utils/logger'
import {
  type BackendService,
  isServiceUnreachable,
  markReachable,
  markUnreachable,
  retryDelay,
} from '../backend'

const logger = {
  info: (msg: string, data?: unknown) => log('signaling', 'info', msg, data),
  error: (msg: string, data?: unknown) => log('signaling', 'error', msg, data),
}

/** DEBUG=true: how long a phone's offer waited, and its answer took. */
const timing = createLogger('timing:tunnel')

/** The relay forgets a room after an hour (ROOM_TTL): register again before. */
const REGISTER_EVERY_MS = 30 * 60 * 1000
/** A relay that restarted forgot the room: checked this often, and reopened. */
const CHECK_ROOM_EVERY_MS = 30 * 1000
/** A relay that doesn't answer within this is taken as down. */
const REQUEST_TIMEOUT_MS = 10_000
/**
 * Seconds a relay may hold the poll for offers until one comes (under
 * REQUEST_TIMEOUT_MS): a phone's offer is answered at once, not on the next
 * poll. A relay from before ignores it and answers at once.
 */
const HOLD_SECONDS = 8
/** Closing the room never holds up turning remote access off. */
const CLOSE_TIMEOUT_MS = 3000
/** While the relay is down it is asked less and less often, down to this. */
const MAX_RETRY_MS = 30_000

interface SignalingRelayOptions {
  /** The room's id, shared with the devices that may connect. */
  secret: string
  /** The host key the room id comes from (hostedRoom.ts). */
  hostKey: string
  /** How often to look for new offers. */
  pollMs: number
  /**
   * Answers a device's SDP offer with this computer's SDP answer, its peer
   * connecting through `iceServers` (the relay's: fetchIceServers).
   */
  answer: (offerSdp: string, iceServers: IceServer[]) => Promise<string>
  /** The relays to open it on; every one this computer announces on by default. */
  relays?: string[]
}

/**
 * Keeps this computer's room open on every signaling relay it announces on
 * (getSignalingRelayUrls) and answers each device's WebRTC offer; returns the
 * function that closes the room everywhere. A relay that is down never holds
 * anything up: every call has a deadline, it is retried with backoff, and the
 * room is opened again as soon as the relay answers.
 */
export function startSignalingRelay(
  options: SignalingRelayOptions,
): () => Promise<void> {
  const relays = options.relays ?? getSignalingRelayUrls()
  const closers = relays.map((base) => openRoomOn(base, options))
  return async () => {
    await Promise.all(closers.map((close) => close()))
  }
}

/** Which relay this is, for the backend status (`relay` is our own). */
function serviceOf(base: string): BackendService {
  return base === getSignalingBaseUrl()
    ? 'relay'
    : `relay:${new URL(base).host}`
}

/** The room on one relay; returns the function that closes it there. */
function openRoomOn(
  base: string,
  { secret, hostKey, pollMs, answer }: SignalingRelayOptions,
): () => Promise<void> {
  const relay = new URL(base).host
  const service = serviceOf(base)
  // Host calls carry the host key; listeners only ever hold the room id.
  const authorization = { authorization: `Bearer ${hostKey}` }
  // Closing the room hangs up a poll the relay holds.
  const closing = new AbortController()
  const call = (
    path: string,
    body?: unknown,
    signal = AbortSignal.any([
      AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      closing.signal,
    ]),
  ) =>
    fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...authorization },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  const answered = async (path: string, body?: unknown) => {
    const res = await call(path, body)
    if (!res.ok) throw new Error(`${path} refused: HTTP ${res.status}`)
    return res
  }

  // Fetched as the room opens, so an answer never waits for them.
  let ice: RoomIceServers = { iceServers: ICE_SERVERS, renewAt: 0 }
  const iceServers = async () => {
    if (Date.now() >= ice.renewAt) {
      ice = await fetchIceServers(base, secret)
    }
    return ice.iceServers
  }

  let registeredAt = 0
  let checkedAt = 0
  let failures = 0
  let retryAt = 0
  let closed = false

  const register = async () => {
    await answered('/signal/register', { secret })
    registeredAt = checkedAt = Date.now()
    void iceServers()
  }

  /** Whether the relay still has the room (it may have restarted). */
  const roomIsOpen = async () => {
    const res = await answered(`/signal/${secret}/check`)
    checkedAt = Date.now()
    return ((await res.json()) as { active?: boolean }).active === true
  }

  /** Answers the pending offers; whether the relay held the poll for them. */
  const answerOffers = async () => {
    const res = await answered(`/signal/${secret}/offers?wait=${HOLD_SECONDS}`)
    const { offers, held } = (await res.json()) as {
      offers: Array<{ sessionId: string; offer: string }>
      held?: boolean
    }
    for (const { sessionId, offer } of offers ?? []) {
      const start = performance.now()
      try {
        await answered(`/signal/${secret}/answer`, {
          sessionId,
          answer: await answer(offer, await iceServers()),
        })
        timing.debug(
          `offer answered on ${relay} in ${Math.round(performance.now() - start)} ms`,
        )
      } catch (error) {
        logger.error('Offer not answered', {
          sessionId,
          error: String(error),
        })
      }
    }
    return held === true
  }

  /**
   * The room is opened at start, after an outage, every half hour, and
   * whenever the relay forgot it (restarted in between two polls).
   */
  const needsRegister = async () => {
    const now = Date.now()
    if (failures > 0 || now - registeredAt > REGISTER_EVERY_MS) return true
    return now - checkedAt > CHECK_ROOM_EVERY_MS && !(await roomIsOpen())
  }

  /** One poll; whether the relay held it (then the next goes at once). */
  const tick = async () => {
    if (Date.now() < retryAt) return false
    try {
      if (await needsRegister()) await register()
      const held = await answerOffers()
      failures = 0
      markReachable(service)
      return held
    } catch (error) {
      if (closed) return false
      failures++
      retryAt =
        Date.now() +
        retryDelay(failures, { firstMs: pollMs, maxMs: MAX_RETRY_MS })
      if (isServiceUnreachable(error)) markUnreachable(service, error)
      else if (failures === 1)
        logger.error('Relay refused the room', { relay, error: String(error) })
      return false
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const poll = async () => {
    const held = await tick()
    if (!closed) timer = setTimeout(poll, held ? 0 : pollMs)
  }
  void poll()
  logger.info('Signaling room open', { relay })

  return async () => {
    closed = true
    clearTimeout(timer)
    closing.abort()
    try {
      await call(
        '/signal/unregister',
        { secret },
        AbortSignal.timeout(CLOSE_TIMEOUT_MS),
      )
    } catch {
      // The relay forgets the room by itself within the hour.
    }
    logger.info('Signaling room closed', { relay })
  }
}
