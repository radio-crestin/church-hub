import { type Context, Hono } from 'hono'
import {
  LIVE_CONTROL_PERMISSION,
  LIVE_MAX_STREAMS,
  LIVE_SIGNAL_MAX_BYTES,
  LIVE_STATE_MAX_BYTES,
  LIVE_VIEW_PERMISSION,
} from '../live/constants'
import { ownMeshPeer } from '../live/ownMeshPeer'
import { parseLivePut } from '../live/parseLivePut'
import { peerInfoOf } from '../live/peerInfoOf'
import { peerTicketKey } from '../live/peerTicketKey'
import { publicPeer } from '../live/publicPeer'
import { refuseOverLiveLimit } from '../live/refuseOverLiveLimit'
import { signPeerTicket } from '../live/signPeerTicket'
import { type MeshStream, streamLive } from '../live/streamLive'
import { iceServersFor } from '../signal/iceServers'
import { randomId } from '../sync/randomId'
import { handleSyncError } from '../sync/handleSyncError'
import { readCaller } from '../sync/readCaller'
import { readJsonBody } from '../sync/readJsonBody'
import { requirePermission } from '../sync/requirePermission'
import { readCachedChurch } from '../sync/state/churchCache'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

/**
 * The live presentation state, through the backend (T-3044): what a
 * church's presentation shows now, published by whoever runs it (the PC,
 * or a browser while the PC is off) and followed by every other device on
 * one stream. The same device tokens as /sync, checked against the church
 * state cached for 15 s (readCachedChurch), so no call waits on the bucket.
 * Pages and the PC that run WebRTC join the church's mesh on the same
 * stream (`?mesh=1`): the backend lists them, relays their signals and
 * signs each a ticket its peers check. Needs the Node runtime
 * (LIVE_REGISTRY): on the Worker it answers 503, but the ticket key.
 */
const live = new Hono<{ Bindings: Bindings }>()

type LiveContext = Context<{ Bindings: Bindings }>

live.onError(handleSyncError)
live.use('/live/*', async (c, next) => {
  await next()
  if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
})

/** A refusal of the caller (401, 403), as against the backend failing. */
const refusesCaller = (error: unknown) =>
  error instanceof SyncError && (error.status === 401 || error.status === 403)

/** The registry, the store and the caller, in the order their 503s and 401 come. */
async function liveCaller(c: LiveContext) {
  const registry = c.env.LIVE_REGISTRY
  if (!registry) {
    throw new SyncError(503, 'not_available', 'Live state needs the Node runtime')
  }
  const store = createSyncStore(c.env)
  const { who, church } = await readCaller(c, store, { read: readCachedChurch })
  return { registry, store, who, church }
}

/** Only the church server (the PC) holds the lease. */
function requireServer(who: { isServer: boolean }): void {
  if (!who.isServer) {
    throw new SyncError(403, 'forbidden', 'Only the church server holds the live lease')
  }
}

/** GET /live/churches/:churchId: the live snapshot (control_room.view). */
live.get('/live/churches/:churchId', async (c) => {
  const { registry, store, who, church } = await liveCaller(c)
  requirePermission(church.state, who, LIVE_VIEW_PERMISSION)
  return c.json(await registry.snapshot(store, who.churchId))
})

/**
 * PUT /live/churches/:churchId { id, state, peerId? } (control_room.control):
 * the next live state. 409 pc_live while the PC holds the lease.
 */
live.put('/live/churches/:churchId', async (c) => {
  const { registry, store, who, church } = await liveCaller(c)
  await refuseOverLiveLimit(c, `live:${who.deviceId}`)
  requirePermission(church.state, who, LIVE_CONTROL_PERMISSION)
  const { id, state, peerId } = parseLivePut(await readJsonBody(c, LIVE_STATE_MAX_BYTES))
  // Only a stream of the writer's own names it: any other is left out.
  const ownPeerId = peerId && registry.ownsStream(who.churchId, who.deviceId, peerId) ? peerId : null
  const { seq, updatedAt } = await registry.publish(store, who.churchId, {
    id,
    state,
    writer: { deviceId: who.deviceId, isServer: who.isServer, peerId: ownPeerId },
  })
  return c.json({ seq, updatedAt })
})

/** POST /live/churches/:churchId/lease: the PC takes or renews its lease. */
live.post('/live/churches/:churchId/lease', async (c) => {
  const { registry, store, who } = await liveCaller(c)
  requireServer(who)
  await refuseOverLiveLimit(c, `live:${who.deviceId}`)
  return c.json(await registry.takeLease(store, who.churchId, who.deviceId))
})

/** DELETE /live/churches/:churchId/lease: the PC lets go (shutting down). */
live.delete('/live/churches/:churchId/lease', async (c) => {
  const { registry, store, who } = await liveCaller(c)
  requireServer(who)
  await registry.releaseLease(store, who.churchId, who.deviceId)
  return c.body(null, 204)
})

/**
 * GET /live/churches/:churchId/stream[?mesh=1]: the live stream
 * (streamLive); `mesh=1` joins the church's mesh (429 too_many_peers past 30).
 */
live.get('/live/churches/:churchId/stream', async (c) => {
  await refuseOverLiveLimit(c, `live-stream:${clientIp(c)}`)
  const { registry, store, who, church } = await liveCaller(c)
  requirePermission(church.state, who, LIVE_VIEW_PERMISSION)
  if ((await registry.streams(who.churchId)) >= LIVE_MAX_STREAMS) {
    c.header('Retry-After', '30')
    throw new SyncError(429, 'rate_limited', 'This church has as many live streams as it takes')
  }
  // Loaded before the stream starts: a bucket error answers 500, not a broken stream.
  await registry.snapshot(store, who.churchId)
  const peerId = randomId(16)
  let mesh: MeshStream | null = null
  if (c.req.query('mesh') === '1') {
    const peer = peerInfoOf(church.state, who, peerId)
    const ticket = await signPeerTicket(store.secret, who.churchId, peer)
    const { publicKey } = await peerTicketKey(store.secret)
    const iceServers = await iceServersFor(c.env, false)
    // Joined last, right before the stream that takes it off again.
    const leave = registry.joinMesh(who.churchId, peer)
    mesh = { peer, ticket, ticketKey: publicKey, iceServers, leave }
  }
  return streamLive(
    c,
    registry,
    store,
    who.churchId,
    peerId,
    {
      deviceId: who.deviceId,
      async stillAllowed() {
        try {
          const again = await readCaller(c, store, { read: readCachedChurch })
          requirePermission(again.church.state, again.who, LIVE_VIEW_PERMISSION)
          return true
        } catch (error) {
          // The backend failing (the bucket) is no reason to cut the stream.
          return !refusesCaller(error)
        }
      },
    },
    mesh
  )
})

/**
 * POST /live/churches/:churchId/ticket { peerId }: a fresh ticket for the
 * caller's own mesh stream, before its ticket expires.
 */
live.post('/live/churches/:churchId/ticket', async (c) => {
  const { registry, store, who, church } = await liveCaller(c)
  await refuseOverLiveLimit(c, `live:${who.deviceId}`)
  requirePermission(church.state, who, LIVE_VIEW_PERMISSION)
  const body = (await readJsonBody(c, LIVE_SIGNAL_MAX_BYTES)) as { peerId?: unknown } | null
  const { peerId } = ownMeshPeer(registry, who, body?.peerId)
  const peer = peerInfoOf(church.state, who, peerId)
  return c.json({
    ticket: await signPeerTicket(store.secret, who.churchId, peer),
    ticketKey: (await peerTicketKey(store.secret)).publicKey,
  })
})

/**
 * POST /live/churches/:churchId/signal { from, to, data }: hands `data` to
 * the mesh peer `to` (its stream's `signal` event), from the caller's own
 * mesh stream `from`, as the backend knows it.
 */
live.post('/live/churches/:churchId/signal', async (c) => {
  const { registry, who, church } = await liveCaller(c)
  await refuseOverLiveLimit(c, `live:${who.deviceId}`)
  requirePermission(church.state, who, LIVE_VIEW_PERMISSION)
  const body = (await readJsonBody(c, LIVE_SIGNAL_MAX_BYTES)) as Record<string, unknown> | null
  const from = ownMeshPeer(registry, who, body?.from)
  const { to, data } = body ?? {}
  if (typeof to !== 'string' || !registry.meshPeer(who.churchId, to)) {
    throw new SyncError(404, 'no_such_peer', 'No such mesh peer in this church')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new SyncError(400, 'invalid_request', 'data must be a JSON object')
  }
  await registry.signal(who.churchId, publicPeer(from), to, data)
  return c.body(null, 204)
})

/** GET /live/ticket-key: the public key peer tickets are signed with. */
live.get('/live/ticket-key', async (c) => {
  if (!c.env.SYNC_SECRET) {
    throw new SyncError(503, 'not_configured', 'Cloud sync is not configured')
  }
  c.header('Cache-Control', 'public, max-age=3600')
  return c.json({ ticketKey: (await peerTicketKey(c.env.SYNC_SECRET)).publicKey })
})

export default live
