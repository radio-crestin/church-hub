import { Hono } from 'hono'
import { openAuditLog } from '../admin/openAuditLog'
import { addDevice } from '../sync/addDevice'
import { advertiseGzipBodies } from '../sync/advertiseGzipBodies'
import { churchPrefix } from '../sync/churchPrefix'
import { clearStalePrefixes } from '../sync/clearStalePrefixes'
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
import { readInstallation } from '../sync/readInstallation'
import { noteDeviceSeen } from '../sync/noteDeviceSeen'
import { readCaller } from '../sync/readCaller'
import { readJsonBody } from '../sync/readJsonBody'
import { refuseAdminDevice } from '../sync/refuseAdminDevice'
import { registerChurch } from '../sync/registerChurch'
import { requirePermission } from '../sync/requirePermission'
import { revokeDevice } from '../sync/revokeDevice'
import { rotatePath } from '../sync/rotatePath'
import type { ChurchState, SyncStore } from '../sync/state/ChurchState'
import { deviceAccount } from '../sync/deviceAccount'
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

const sync = new Hono<{ Bindings: Bindings }>()

sync.onError(handleSyncError)
// Every /sync route, the owner's (/sync/owner/*) included. Each body is
// capped where it is read (readJsonBody, or a route's own limit).
sync.use('/sync/*', advertiseGzipBodies)

/**
 * The caller and its church (readCaller), with a phone's or browser's call
 * noted as when it was last seen, and what is left under the paths the
 * church moved away from deleted (clearStalePrefixes). Only here: the
 * /live routes write no church state.
 */
async function syncCaller(...args: Parameters<typeof readCaller>) {
  const { who, church } = await readCaller(...args)
  if (church.state.stalePrefixes?.length) {
    await clearStalePrefixes(args[1], church.state.id)
  }
  return { who, church: await noteDeviceSeen(args[1], church, who) }
}

/** Where the church is read from now, after a write or a rotation. */
function readLocation(store: SyncStore, state: ChurchState) {
  return {
    pathSecret: state.pathSecret,
    readUrl: store.bucket.publicUrl(churchPrefix(state.id, state.pathSecret)),
  }
}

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
  return c.json(readLocation(store, church.state))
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
    ...readLocation(store, church.state),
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
  const { profile } = church.state
  return c.json({
    deviceId: who.deviceId,
    userId: who.userId,
    isServer: who.isServer,
    isAdmin: who.admin !== null,
    expiresAt: who.admin?.expiresAt ?? null,
    // What the web app names it by, and its address (/<slug>/…), followed on a rename.
    church: { name: profile?.name ?? null, slug: profile?.slug ?? null },
    account: deviceAccount(church.state, who.userId),
  })
})

/** GET /sync/churches/:churchId/devices: every device, revoked ones too. */
sync.get('/sync/churches/:churchId/devices', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  return c.json({ devices: listDevices(church.state) })
})

/** POST /sync/churches/:churchId/devices: a token for one of the users. */
sync.post('/sync/churches/:churchId/devices', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  const body = (await readJsonBody(c)) as { userId?: unknown; name?: unknown }
  if (typeof body?.userId !== 'string' || typeof body.name !== 'string') {
    throw new SyncError(400, 'invalid_request', 'userId and name are required')
  }
  const name = body.name.slice(0, 200)
  // A super admin's device makes only devices bound to the same admin and expiry.
  const device = who.admin
    ? await addAdminDevice(store, who.churchId, {
        userId: body.userId,
        name: `${name} (${deviceName('admin', who.admin.account.email)})`,
        admin: who.admin,
        audit: openAuditLog(c.env),
        action: 'add_device_as_admin',
        after: { parentDeviceId: who.deviceId },
      })
    : await addDevice(store, who.churchId, { userId: body.userId, name })
  return c.json(device, 201)
})

/** DELETE /sync/churches/:churchId/devices/:deviceId: revoke, rotate the path. */
sync.delete('/sync/churches/:churchId/devices/:deviceId', async (c) => {
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, MANAGE_PERMISSION)
  const state = await revokeDevice(store, who.churchId, c.req.param('deviceId'))
  return c.json({ revoked: true, ...readLocation(store, state) })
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
  return c.json({ ...result, ...readLocation(store, state) })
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
  return c.json(readLocation(store, await rotatePath(store, who.churchId)))
})

export default sync
