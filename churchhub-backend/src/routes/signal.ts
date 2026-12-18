import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { authorizeHost } from '../signal/authorizeHost'
import {
  markHostPolled,
  registerRoom,
  roomIsOpen,
  roomRegistered,
  unregisterRoom,
} from '../signal/hostSeen'
import { isHostedRoom } from '../signal/isHostedRoom'
import { refuseOverLimit } from '../signal/refuseOverLimit'
import { holdMs } from '../signal/holdMs'
import { takeOffers } from '../signal/takeOffers'
import {
  ANSWER_TTL,
  MAX_PENDING_OFFERS,
  OFFER_TTL,
  SDP_MAX_LENGTH,
  SECRET_PATTERN,
  SESSION_ID_PATTERN,
} from '../signal/constants'
import { iceServersFor, iceServersTtl, offersTurn } from '../signal/iceServers'
import { listenerPageHtml } from '../signal/listenerPageHtml'
import { mayUseTurn } from '../signal/mayUseTurn'
import { listenerPagePolicy } from '../signal/listenerPagePolicy'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'

/**
 * The WebRTC signaling relay. Two parties use a room:
 * - the host (the church computer) opens and closes it, takes the pending
 *   offers and answers them. For a hosted room (an "h1…" id, see
 *   signal/hostedRoomId.ts) every such call carries the host key the id
 *   comes from, as `Authorization: Bearer <key>`; a room id the released
 *   apps make keeps working with the id alone (signal/authorizeHost.ts);
 * - a listener (a phone) holds the room id alone: it checks whether the room
 *   is open, leaves its own offer and reads the answer to it, by the session
 *   id only it was given.
 * A room is open while it is registered and its host is seen: it polls for
 * offers every few seconds (signal/hostSeen.ts), so a host gone without
 * closing its room (switched off) reads closed within minutes, not the hour
 * a registered room lasts.
 */
const signal = new Hono<{ Bindings: Bindings }>()

type SignalContext = Context<{ Bindings: Bindings }>

signal.use(
  '/signal/*',
  bodyLimit({
    maxSize: 2 * SDP_MAX_LENGTH,
    onError: (c) => c.json({ error: 'Request is too large' }, 413),
  })
)

function isRoomSecret(value: unknown): value is string {
  return typeof value === 'string' && SECRET_PATTERN.test(value)
}

function isSdp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= SDP_MAX_LENGTH
}

/** The JSON body as an object, or null when it is not one. */
async function readBody(c: SignalContext): Promise<Record<string, unknown> | null> {
  const body = await c.req.json().catch(() => null)
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : null
}

/** The room secret in the path, or null when it can't be one. */
function roomSecret(c: SignalContext): string | null {
  const secret = c.req.param('secret')
  return isRoomSecret(secret) ? secret : null
}

const invalidRoom = (c: SignalContext) =>
  c.json({ error: 'Room not found or inactive' }, 404)

/**
 * Anyone can make a hosted room's key, so opening a new hosted room counts
 * against the caller's write limit; registering one that is open (the PC's
 * every 30 min) never does, so a live PC is never refused. A released app's
 * room is counted by authorizeHost on every register.
 */
async function refuseNewHostedRoomOverLimit(c: SignalContext, secret: string) {
  if (!isHostedRoom(secret) || (await roomRegistered(c.env, secret))) return null
  return refuseOverLimit(c)
}

/**
 * POST /signal/register (host)
 * Opens the room. Body: { secret: string }
 * Header, for a hosted room: Authorization: Bearer <hostKey>
 */
signal.post('/signal/register', async (c) => {
  const secret = (await readBody(c))?.secret
  if (!isRoomSecret(secret)) return c.json({ error: 'secret is required' }, 400)
  const refused = await authorizeHost(c, secret)
  if (refused) return refused
  const limited = await refuseNewHostedRoomOverLimit(c, secret)
  if (limited) return limited

  await registerRoom(c.env, secret)

  return c.json({ success: true })
})

/**
 * POST /signal/unregister (host)
 * Closes the room. Body: { secret: string }
 * Header, for a hosted room: Authorization: Bearer <hostKey>
 */
signal.post('/signal/unregister', async (c) => {
  const secret = (await readBody(c))?.secret
  if (!isRoomSecret(secret)) return c.json({ error: 'secret is required' }, 400)
  const refused = await authorizeHost(c, secret)
  if (refused) return refused

  await unregisterRoom(c.env, secret)
  return c.json({ success: true })
})

/**
 * POST /signal/:secret/offer (listener)
 * Leaves an SDP offer for the host to answer.
 * Body: { offer: string }
 * Returns: { sessionId: string }, the id only this listener reads its answer by.
 */
signal.post('/signal/:secret/offer', async (c) => {
  const secret = roomSecret(c)
  if (!secret) return invalidRoom(c)
  const limited = await refuseOverLimit(c)
  if (limited) return limited

  if (!(await roomIsOpen(c.env, secret))) return invalidRoom(c)

  const offer = (await readBody(c))?.offer
  if (!isSdp(offer)) return c.json({ error: 'offer is required' }, 400)

  const pendingKey = `pending:${secret}`
  const existing = await c.env.SIGNALING_KV.get(pendingKey)
  const pendingList: string[] = existing ? JSON.parse(existing) : []
  if (pendingList.length >= MAX_PENDING_OFFERS) {
    return c.json({ error: 'Too many pending offers, try again' }, 429)
  }

  const sessionId = crypto.randomUUID()

  await c.env.SIGNALING_KV.put(
    `offer:${secret}:${sessionId}`,
    JSON.stringify({ offer, createdAt: Date.now() }),
    { expirationTtl: OFFER_TTL },
  )

  // Add sessionId to the pending offers list for this room
  pendingList.push(sessionId)
  await c.env.SIGNALING_KV.put(pendingKey, JSON.stringify(pendingList), {
    expirationTtl: OFFER_TTL,
  })
  await c.env.SIGNAL_OFFER_BELL?.ring(secret)

  return c.json({ sessionId })
})

/**
 * GET /signal/:secret/offers[?wait=<seconds>] (host)
 * Takes the pending SDP offers. With `wait`, where the relay can hold it
 * (holdMs.ts), an empty answer is held until a phone leaves an offer or the
 * time is up, so an idle host asks a few times a minute instead of every
 * 2 s; such an answer says `held: true`, and whether the room is still
 * `registered` (a restarted relay forgot it: the host opens it again).
 * Header, for a hosted room: Authorization: Bearer <hostKey>
 * Returns: { offers: Array<{ sessionId: string, offer: string }>, held?, registered? }
 */
signal.get('/signal/:secret/offers', async (c) => {
  const secret = roomSecret(c)
  if (!secret) return c.json({ offers: [] })
  const refused = await authorizeHost(c, secret)
  if (refused) return refused
  await markHostPolled(c, secret)

  const ms = holdMs(c)
  if (ms === 0) return c.json({ offers: await takeOffers(c.env, secret) })
  if (!(await roomRegistered(c.env, secret))) {
    return c.json({ offers: [], registered: false })
  }
  const waiting = c.env.SIGNAL_OFFER_BELL?.wait(secret, ms)
  if (!waiting) return c.json({ offers: await takeOffers(c.env, secret) })
  // Listening before the first look: an offer left in between still rings.
  c.req.raw.signal.addEventListener('abort', waiting.stop)
  try {
    let offers = await takeOffers(c.env, secret)
    if (offers.length === 0 && (await waiting.rung)) {
      offers = await takeOffers(c.env, secret)
    }
    return c.json({ offers, held: true, registered: true })
  } finally {
    waiting.stop()
  }
})

/**
 * POST /signal/:secret/answer (host)
 * Answers one listener's offer.
 * Header, for a hosted room: Authorization: Bearer <hostKey>
 * Body: { sessionId: string, answer: string }
 */
signal.post('/signal/:secret/answer', async (c) => {
  const secret = roomSecret(c)
  if (!secret) return invalidRoom(c)
  const body = await readBody(c)
  const sessionId = body?.sessionId
  const answer = body?.answer

  if (
    typeof sessionId !== 'string' ||
    !SESSION_ID_PATTERN.test(sessionId) ||
    !isSdp(answer)
  ) {
    return c.json({ error: 'sessionId and answer are required' }, 400)
  }
  const refused = await authorizeHost(c, secret)
  if (refused) return refused

  await c.env.SIGNALING_KV.put(
    `answer:${secret}:${sessionId}`,
    JSON.stringify({ answer, createdAt: Date.now() }),
    { expirationTtl: ANSWER_TTL },
  )

  return c.json({ success: true })
})

/**
 * GET /signal/:secret/answer/:sessionId (listener)
 * Polls for the host's answer to this listener's own offer.
 * Returns: { answer: string } or { pending: true }
 */
signal.get('/signal/:secret/answer/:sessionId', async (c) => {
  const secret = roomSecret(c)
  const sessionId = c.req.param('sessionId')
  if (!secret || !SESSION_ID_PATTERN.test(sessionId)) {
    return c.json({ pending: true })
  }

  const data = await c.env.SIGNALING_KV.get(`answer:${secret}:${sessionId}`)
  if (!data) return c.json({ pending: true })

  const parsed = JSON.parse(data)
  // Clean up consumed answer
  await c.env.SIGNALING_KV.delete(`answer:${secret}:${sessionId}`)

  return c.json({ answer: parsed.answer })
})

/**
 * GET /signal/:secret/check (listener, and the host)
 * Whether the room is open and its host still there (roomIsOpen); nothing
 * else of it. Returns: { active: boolean }
 */
signal.get('/signal/:secret/check', async (c) => {
  const secret = roomSecret(c)
  if (!secret) return c.json({ active: false })
  return c.json({ active: await roomIsOpen(c.env, secret) })
})

/**
 * GET /signal/:secret/ice-servers (host and devices)
 * The ICE servers to connect with, fetched before each connection: public
 * STUN for anyone, TURN credentials too when this relay has a TURN server
 * and the caller may use it (mayUseTurn). Older apps never ask, and keep
 * their built-in STUN list.
 * Returns: { iceServers: RTCIceServer[], ttl: seconds they stay valid }
 */
signal.get('/signal/:secret/ice-servers', async (c) => {
  const secret = roomSecret(c)
  if (!secret) return invalidRoom(c)
  const limited = await refuseOverLimit(c)
  if (limited) return limited
  const withTurn = offersTurn(c.env) && (await mayUseTurn(c, secret))
  c.header('Cache-Control', 'no-store')
  return c.json({
    iceServers: await iceServersFor(c.env, withTurn),
    ttl: iceServersTtl(c.env),
  })
})

/**
 * GET /listen/:secret
 * Serve the standalone listener HTML page.
 */
signal.get('/listen/:secret', async (c) => {
  const secret = roomSecret(c)
  if (!secret) return c.json({ error: 'Not found' }, 404)
  const baseUrl = publicBaseUrl(c.env, c.req.url)
  const nonce = crypto.randomUUID().replace(/-/g, '')
  c.header('Content-Security-Policy', listenerPagePolicy(baseUrl, nonce))
  c.header('Cache-Control', 'no-store')
  return c.html(listenerPageHtml(secret, baseUrl, nonce))
})

export default signal
