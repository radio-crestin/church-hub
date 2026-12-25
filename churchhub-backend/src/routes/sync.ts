import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { openAuditLog } from '../admin/openAuditLog'
import { SECRET_PATTERN } from '../signal/constants'
import { addDevice } from '../sync/addDevice'
import { advertiseEntityTypes } from '../sync/advertiseEntityTypes'
import { advertiseGzipBodies } from '../sync/advertiseGzipBodies'
import { MAX_BIBLE_BYTES, parseBibles } from '../sync/bibles/parseBibles'
import { publishBibles } from '../sync/bibles/publishBibles'
import { storeBible } from '../sync/bibles/storeBible'
import { commitChanges } from '../sync/commitChanges'
import { compact } from '../sync/compact'
import { compactAfter } from '../sync/compactAfter'
import { deleteMediaItem } from '../sync/media/deleteMediaItem'
import { mediaLimits } from '../sync/media/mediaLimits'
import { parseMediaItems } from '../sync/media/parseMediaItems'
import { parseMediaUpload } from '../sync/media/parseMediaUpload'
import { publishMedia } from '../sync/media/publishMedia'
import { putMediaItem } from '../sync/media/putMediaItem'
import { handleSyncError } from '../sync/handleSyncError'
import { listDevices } from '../sync/listDevices'
import { addAdminDevice } from '../sync/members/addAdminDevice'
import { deviceName } from '../sync/members/openMemberDevice'
import { claimChurch } from '../sync/owner/claimChurch'
import { verifyOwnerTicket } from '../sync/owner/ownerTicket'
import { syncOpenApi } from '../sync/openapi'
import { parseChanges } from '../sync/parseChanges'
import { readBearerToken } from '../sync/readBearerToken'
import { churchOfPcRoom } from '../sync/pcRoomIndex'
import { readInstallation } from '../sync/readInstallation'
import { readJsonBody } from '../sync/readJsonBody'
import { requireMayActAs } from '../sync/requireMayActAs'
import { refuseAdminDevice } from '../sync/refuseAdminDevice'
import { registerChurch } from '../sync/registerChurch'
import { requirePermission } from '../sync/requirePermission'
import { revokeDevice } from '../sync/revokeDevice'
import { rotatePath } from '../sync/rotatePath'
import { describeDevice } from '../sync/describeDevice'
import { readLocation } from '../sync/readLocation'
import { setPcRoom } from '../sync/setPcRoom'
import { syncCaller } from '../sync/syncCaller'
import { churchOfAddress } from '../churchProfile/churchOfAddress'
import { ensureChurchAddress } from '../churchProfile/ensureChurchAddress'
import { limitPublicReads } from '../utils/limitPublicReads'
import type { SyncStore } from '../sync/state/ChurchState'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

/** Pinned, so the docs page runs only the Scalar build it was checked with. */
const SCALAR_VERSION = '1.76.4'
/** Managing devices and access needs the app's user management permission. */
const MANAGE_PERMISSION = 'users.edit'
/** Uploading and deleting media is the app's gallery permission. */
const MEDIA_PERMISSION = 'displays.edit'
/** A PC's room in a body: far more than one takes. */
const ROOM_BODY_BYTES = 1024

const sync = new Hono<{ Bindings: Bindings }>()

sync.onError(handleSyncError)
// Every /sync route, the owner's (/sync/owner/*) included. Each body is
// capped where it is read (readJsonBody, or a route's own limit).
sync.use('/sync/*', advertiseGzipBodies)
sync.use('/sync/*', advertiseEntityTypes)

sync.get('/sync/openapi.json', (c) => c.json(syncOpenApi))

/** GET /sync/docs: the OpenAPI document, rendered by Scalar. */
sync.get('/sync/docs', (c) =>
  c.html(
    '<!doctype html><html><head><title>Church Hub cloud sync</title>' +
      '<meta charset="utf-8"></head><body>' +
      '<script id="api-reference" data-url="/sync/openapi.json"></script>' +
      `<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>` +
      '</body></html>'
  )
)

/** POST /sync/churches: register a church server, owned or as a guest. */
sync.post('/sync/churches', async (c) => {
  if (c.env.SYNC_RATE_LIMITER) {
    const ip = clientIp(c)
    const { success } = await c.env.SYNC_RATE_LIMITER.limit({
      key: `sync-register:${ip}`,
    })
    if (!success) throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
  const body = (await readJsonBody(c)) as { name?: unknown; ownerTicket?: unknown }
  const name =
    typeof body?.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 200)
      : 'Church server'
  const store = createSyncStore(c.env)
  const owner =
    body?.ownerTicket === undefined || body.ownerTicket === null
      ? null
      : await verifyOwnerTicket(String(body.ownerTicket), store.secret)
  const installation = readInstallation((header) => c.req.header(header))
  return c.json(await registerChurch(store, name, owner, installation), 201)
})

/** POST /sync/churches/:churchId/owner: a guest church claimed by its owner. */
sync.post('/sync/churches/:churchId/owner', async (c) => {
  const body = (await readJsonBody(c)) as { ownerTicket?: unknown }
  const store = createSyncStore(c.env)
  const owner = await verifyOwnerTicket(
    typeof body?.ownerTicket === 'string' ? body.ownerTicket : null,
    store.secret
  )
  const { who } = await syncCaller(c, store)
  if (!who.isServer) {
    throw new SyncError(403, 'forbidden', 'Only the church server can claim it')
  }
  return c.json(await claimChurch(store, who.churchId, owner))
})

/**
 * POST /sync/churches/:churchId/takeover: this PC keeps the church server
 * (the user chose it after a 409 server_in_use); the other PC is refused.
 */
sync.post('/sync/churches/:churchId/takeover', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store, { takeover: true })
  if (!who.isServer) {
    throw new SyncError(403, 'forbidden', 'Only the church server can')
  }
  return c.json(await readLocation(c, store, church.state, who))
})

/**
 * GET /sync/churches/:churchId/path: where to read, after a rotation, and,
 * for the church PC only, who owns the church. The church PC checks in
 * with it now and then; a phone needs only the path.
 */
sync.get('/sync/churches/:churchId/path', async (c) => {
  const store = createSyncStore(c.env)
  const { church, who } = await syncCaller(c, store)
  return c.json({
    ...(await readLocation(c, store, church.state, who)),
    ownerEmail: who.isServer ? (church.state.owner?.email ?? null) : null,
  })
})

/**
 * GET /sync/churches/:churchId/device: the device behind the token, and its
 * user. The church PC asks it with a phone's token before it lets the phone
 * in over WebRTC (T-174): a revoked token is refused here first. A device a
 * Church Hub super admin opened says so, and when its token expires.
 */
sync.get('/sync/churches/:churchId/device', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  return c.json(await describeDevice(store, church, who))
})

/**
 * What GET …/device answers, with the church's id and where it is read, for
 * a device that found its church another way than by its id. Null (no church
 * found) is refused like a bad token (401).
 */
async function deviceOfFoundChurch(
  c: Context<{ Bindings: Bindings }>,
  store: SyncStore,
  churchId: string | null
) {
  if (!churchId) throw new SyncError(401, 'unauthorized', 'Invalid token')
  const { who, church } = await syncCaller(c, store, { churchId })
  return c.json({
    churchId,
    readUrl: (await readLocation(c, store, church.state, who)).readUrl,
    ...(await describeDevice(store, church, who)),
  })
}

/**
 * GET /sync/churches/by-slug/:slug/device: what GET …/device answers, for
 * a device that knows only its church's address and its token (a short
 * join link, `/<slug>/join#t=…`), with the church's id and where it is
 * read. An unknown address is refused like a bad token (401).
 */
sync.get('/sync/churches/by-slug/:slug/device', async (c) => {
  await limitPublicReads(c)
  readBearerToken(c.req.header('Authorization'))
  const store = createSyncStore(c.env)
  return deviceOfFoundChurch(c, store, await churchOfAddress(store, c.req.param('slug')))
})

/**
 * POST /sync/churches/by-room/device { room }: the same, for a phone that
 * joined before the app kept its church (v0.1.118): it knows only its PC's
 * room and its token. The room is a secret, so it comes in the body, never
 * in a path a proxy logs.
 */
sync.post('/sync/churches/by-room/device', async (c) => {
  await limitPublicReads(c)
  readBearerToken(c.req.header('Authorization'))
  const { room } = ((await readJsonBody(c, ROOM_BODY_BYTES)) ?? {}) as { room?: unknown }
  if (typeof room !== 'string' || !SECRET_PATTERN.test(room)) {
    throw new SyncError(400, 'invalid_request', 'room is required')
  }
  const store = createSyncStore(c.env)
  return deviceOfFoundChurch(c, store, await churchOfPcRoom(store, room))
})

/**
 * PUT /sync/churches/:churchId/pc-room: where the church PC answers over
 * WebRTC (its remote access room and relay; null room: off), for its
 * devices to read instead of their join link's. The church PC only. Answers
 * with the church's address too, for the links the PC makes (`/<slug>/watch`).
 */
sync.put('/sync/churches/:churchId/pc-room', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  if (!who.isServer) {
    throw new SyncError(403, 'forbidden', 'Only the church server has a room')
  }
  const body = await readJsonBody(c)
  const { church: current, slug } = await ensureChurchAddress(store, church)
  return c.json({ pc: await setPcRoom(store, current, body), slug })
})

/** GET /sync/churches/:churchId/devices: every device, revoked ones too. */
sync.get('/sync/churches/:churchId/devices', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  return c.json({ devices: await listDevices(store, church.state) })
})

/**
 * POST /sync/churches/:churchId/devices: a token for one of the users, and
 * the church's address its join link opens (`/<slug>/join`).
 */
sync.post('/sync/churches/:churchId/devices', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  const body = (await readJsonBody(c)) as { userId?: unknown; name?: unknown }
  if (typeof body?.userId !== 'string' || typeof body.name !== 'string') {
    throw new SyncError(400, 'invalid_request', 'userId and name are required')
  }
  requireMayActAs(church.state, who, body.userId)
  const name = body.name.slice(0, 200)
  const { church: current, slug } = await ensureChurchAddress(store, church)
  // A super admin's device makes only devices bound to the same admin and expiry.
  const { deviceId, token } = who.admin
    ? await addAdminDevice(store, who.churchId, {
        userId: body.userId,
        name: `${name} (${deviceName('admin', who.admin.account.email)})`,
        admin: who.admin,
        audit: openAuditLog(c.env),
        action: 'add_device_as_admin',
        after: { parentDeviceId: who.deviceId },
      }, current)
    : await addDevice(store, who.churchId, { userId: body.userId, name }, current)
  return c.json({ deviceId, token, slug }, 201)
})

/** DELETE /sync/churches/:churchId/devices/:deviceId: revoke, rotate the path. */
sync.delete('/sync/churches/:churchId/devices/:deviceId', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  const { state } = await revokeDevice(store, who.churchId, c.req.param('deviceId'))
  return c.json({ revoked: true, ...(await readLocation(c, store, state, who)) })
})

/**
 * POST /sync/churches/:churchId/media: the media the church's synced data
 * references, from a PC from before uploads were kept in the bucket. Lists
 * what is in the bucket for readers and hands out uploads for the rest.
 */
sync.post('/sync/churches/:churchId/media', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  if (!who.isServer) {
    throw new SyncError(403, 'forbidden', 'Only the church server publishes media')
  }
  const items = parseMediaItems(await readJsonBody(c))
  return c.json(await publishMedia(store, church.state, items, mediaLimits(c.env)))
})

/**
 * POST /sync/churches/:churchId/bibles: the Bible translations the church PC
 * holds, for its other devices to read; answers the files still to PUT.
 */
sync.post('/sync/churches/:churchId/bibles', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  if (!who.isServer) {
    throw new SyncError(403, 'forbidden', 'Only the church server publishes Bibles')
  }
  return c.json(await publishBibles(store, church.state, parseBibles(await readJsonBody(c))))
})

/** PUT /sync/churches/:churchId/bibles/:hash: one translation's gzipped file. */
sync.put(
  '/sync/churches/:churchId/bibles/:hash{[0-9a-f]{64}}',
  bodyLimit({
    maxSize: MAX_BIBLE_BYTES,
    onError: () => {
      throw new SyncError(413, 'too_large', 'The Bible is too large')
    },
  }),
  async (c) => {
    const store = createSyncStore(c.env)
    const { who, church } = await syncCaller(c, store)
    if (!who.isServer) {
      throw new SyncError(403, 'forbidden', 'Only the church server publishes Bibles')
    }
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    await storeBible(store, church.state, c.req.param('hash'), bytes)
    return c.body(null, 204)
  }
)

/**
 * POST /sync/churches/:churchId/media/items: one file into the church's
 * media, from any device allowed to edit the gallery (putMediaItem).
 */
sync.post('/sync/churches/:churchId/media/items', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MEDIA_PERMISSION)
  const file = parseMediaUpload(await readJsonBody(c))
  return c.json(await putMediaItem(store, church.state, who, file, mediaLimits(c.env)))
})

/** DELETE /sync/churches/:churchId/media/items/:id: out of the gallery. */
sync.delete('/sync/churches/:churchId/media/items/:id', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MEDIA_PERMISSION)
  await deleteMediaItem(store, church.state, c.req.param('id'))
  return c.json({ deleted: true })
})

/** POST /sync/churches/:churchId/changes: one checked, versioned write. */
sync.post('/sync/churches/:churchId/changes', async (c) => {
  // The caller first: an unknown one never gets a body decompressed.
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  const changes = parseChanges(await readJsonBody(c))
  const { state, ...result } = await commitChanges(
    store,
    who,
    changes,
    compactAfter(c.env),
    church
  )
  // Live streams fetch the segment at once instead of at their next poll.
  // The write is committed: a failed notice is only logged.
  const { seq, prevSeq, segment } = result
  await c.env.LIVE_REGISTRY?.announceChanges(who.churchId, {
    seq,
    prevSeq,
    segment,
    deviceId: who.deviceId,
  }).catch((error: Error) => console.error('[sync] live changes notice failed:', error.message))
  return c.json({ ...result, ...(await readLocation(c, store, state, who)) })
})

/** POST /sync/churches/:churchId/compact: write a snapshot now. */
sync.post('/sync/churches/:churchId/compact', async (c) => {
  const store = createSyncStore(c.env)
  const { who } = await syncCaller(c, store)
  const { snapshotSeq } = await compact(store, who.churchId)
  return c.json({ snapshotSeq })
})

/** POST /sync/churches/:churchId/rotate: move to a fresh path secret. */
sync.post('/sync/churches/:churchId/rotate', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  refuseAdminDevice(who, 'A Church Hub admin’s device can’t move the church’s read path')
  return c.json(await readLocation(c, store, await rotatePath(store, who.churchId), who))
})

export default sync
