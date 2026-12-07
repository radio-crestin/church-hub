import { type Context, Hono } from 'hono'
import {
  LIVE_CONTROL_PERMISSION,
  LIVE_MAX_STREAMS,
  LIVE_STATE_MAX_BYTES,
  LIVE_VIEW_PERMISSION,
} from '../live/constants'
import { parseLivePut } from '../live/parseLivePut'
import { refuseOverLiveLimit } from '../live/refuseOverLiveLimit'
import { streamLive } from '../live/streamLive'
import { handleSyncError } from '../sync/handleSyncError'
import { randomId } from '../sync/randomId'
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
 * Needs the Node runtime (LIVE_REGISTRY): on the Worker it answers 503.
 */
const live = new Hono<{ Bindings: Bindings }>()

type LiveContext = Context<{ Bindings: Bindings }>

live.onError(handleSyncError)
live.use('/live/*', async (c, next) => {
  await next()
  c.header('Cache-Control', 'no-store')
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

/** GET /live/churches/:churchId/stream: the live stream (streamLive). */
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
  return streamLive(c, registry, store, who.churchId, randomId(16), {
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
  })
})

export default live
