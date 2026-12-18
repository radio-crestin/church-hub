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
/** Closing the room never holds up turning remote access off. */
const CLOSE_TIMEOUT_MS = 3000
/** While the relay is down it is asked less and less often, down to this. */
const MAX_RETRY_MS = 30_000
/**
 * A relay that can hold the request for offers answers when a phone leaves
 * one, or after this; the room then asks again at once (relay's holdMs.ts).
 */
const HOLD_SECONDS = 25
/** A held answer sooner than this with no offer is taken as not held. */
const SHORTEST_HOLD_MS = 1000

interface SignalingRelayOptions {
  /** The room's id, shared with the devices that may connect. */
  secret: string
  /** The host key the room id comes from (hostedRoom.ts). */
  hostKey: string
  /** How often to look for new offers on a relay that can't hold the request. */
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
 * room is opened again as soon as the relay answers. A relay that can hold
 * the request for offers answers as soon as a phone leaves one, so an idle
 * room asks it a few times a minute; one that can't (the legacy Worker) is
 * polled every `pollMs`.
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
  // Closing the room ends a held request at once.
  const closing = new AbortController()
  // Host calls carry the host key; listeners only ever hold the room id.
  const authorization = { authorization: `Bearer ${hostKey}` }
  const call = (
    path: string,
    body?: unknown,
    timeoutMs = REQUEST_TIMEOUT_MS,
    endsOnClose = false,
  ) => {
    const deadline = AbortSignal.timeout(timeoutMs)
    return fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...authorization },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: endsOnClose
        ? AbortSignal.any([deadline, closing.signal])
        : deadline,
    })
  }
  const answered = async (
    path: string,
    body?: unknown,
    timeoutMs = REQUEST_TIMEOUT_MS,
    endsOnClose = false,
  ) => {
    const res = await call(path, body, timeoutMs, endsOnClose)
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
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined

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

  /**
   * Takes the pending offers, held by the relay until one comes when it can,
   * and answers each; returns whether to ask again at once (the relay held
   * the request) rather than after `pollMs`.
   */
  const answerOffers = async () => {
    const asked = Date.now()
    const res = await answered(
      `/signal/${secret}/offers?wait=${HOLD_SECONDS}`,
      undefined,
      HOLD_SECONDS * 1000 + REQUEST_TIMEOUT_MS,
      true,
    )
    const { offers, held, registered } = (await res.json()) as {
      offers?: Array<{ sessionId: string; offer: string }>
      held?: boolean
      registered?: boolean
    }
    // The relay says whether it still has the room: no check needed.
    if (registered === false) registeredAt = 0
    else if (registered) checkedAt = Date.now()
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
    return (
      held === true &&
      (!!offers?.length || Date.now() - asked >= SHORTEST_HOLD_MS)
    )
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

  const askAfter = (ms: number) => {
    if (!closed) timer = setTimeout(ask, ms)
  }

  const ask = async () => {
    let again: boolean
    try {
      if (await needsRegister()) await register()
      again = await answerOffers()
      failures = 0
      markReachable(service)
    } catch (error) {
      if (closed) return
      failures++
      if (isServiceUnreachable(error)) markUnreachable(service, error)
      else if (failures === 1)
        logger.error('Relay refused the room', { relay, error: String(error) })
      askAfter(retryDelay(failures, { firstMs: pollMs, maxMs: MAX_RETRY_MS }))
      return
    }
    askAfter(again ? 0 : pollMs)
  }

  void ask()
  logger.info('Signaling room open', { relay })

  return async () => {
    closed = true
    clearTimeout(timer)
    closing.abort()
    try {
      await call('/signal/unregister', { secret }, CLOSE_TIMEOUT_MS)
    } catch {
      // The relay forgets the room by itself within the hour.
    }
    logger.info('Signaling room closed', { relay })
  }
}
