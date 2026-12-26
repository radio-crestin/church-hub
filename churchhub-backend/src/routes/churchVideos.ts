import { type Context, Hono } from 'hono'
import { emailSettings, isEmailConfigured } from '../accounts/email/emailSettings'
import { sendEmail } from '../accounts/email/sendEmail'
import { MAX_PAGE_WATCHERS, MAX_WATCHERS, VIDEOS_PERMISSION } from '../churchVideos/constants'
import { keepVideo } from '../churchVideos/keepVideo'
import { openVideoPage, refuseLink } from '../churchVideos/openVideoPage'
import { parseVideo, readVideoId } from '../churchVideos/parseVideo'
import { readPublicVideo } from '../churchVideos/readPublicVideo'
import { removeVideo } from '../churchVideos/removeVideo'
import { parseStorageRequest, requestStorage } from '../churchVideos/requestStorage'
import { setVideoPage } from '../churchVideos/setVideoPage'
import { storageRequestEmail } from '../churchVideos/storageRequestEmail'
import { streamVideo } from '../churchVideos/streamVideo'
import { streamVideoPage } from '../churchVideos/streamVideoPage'
import type { StorageRequest } from '../churchVideos/types'
import { readChurchVideos } from '../churchVideos/updateChurchVideos'
import { videoChannels } from '../churchVideos/videoKeys'
import { readBefore, videosBefore } from '../churchVideos/videosBefore'
import { refuseOverLimit } from '../sharedScreens/refuseOverLimit'
import type { SharedScreenHub } from '../sharedScreens/types'
import { handleSyncError } from '../sync/handleSyncError'
import { churchName } from '../sync/members/churchName'
import { readJsonBody } from '../sync/readJsonBody'
import { requirePermission } from '../sync/requirePermission'
import type { ChurchState } from '../sync/state/ChurchState'
import { createSyncStore } from '../sync/state/createSyncStore'
import { syncCaller } from '../sync/syncCaller'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type VideosContext = Context<{ Bindings: Bindings }>

const BODY_MAX_BYTES = 16 * 1024

/**
 * A church's livestream videos on the hub (T-366): the church PC publishes
 * each one's address in the church's own storage (no video passes through
 * here); anyone with a video's id watches it, and the church's secret page
 * lists them all, pushed as they come.
 */
const churchVideos = new Hono<{ Bindings: Bindings }>()
churchVideos.onError(handleSyncError)
for (const path of ['/videos/*', '/video-page/*', '/sync/churches/:churchId/videos/*'] as const) {
  churchVideos.use(path, async (c, next) => {
    await next()
    // A removed video or a replaced link stops at once.
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
  })
}

/** A device of the church whose user runs its livestream (or the church PC). */
async function videosCaller(c: VideosContext) {
  if (await refuseOverLimit(c, `videos:${clientIp(c)}`, c.env.VIDEO_LISTS_RATE_LIMITER)) {
    throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
  const store = createSyncStore(c.env)
  const { who, church } = await syncCaller(c, store)
  requirePermission(church.state, who, VIDEOS_PERMISSION)
  return { store, who, church: church.state, hub: c.env.SHARED_SCREENS_HUB }
}

/** GET /sync/churches/:churchId/videos[?before]: the newest videos or older ones, the secret page's link, the storage request. */
churchVideos.get('/sync/churches/:churchId/videos', async (c) => {
  const { store, church } = await videosCaller(c)
  const before = readBefore(c.req.query('before'))
  const { videos, page, storageRequest } = await readChurchVideos(store, church.id)
  return c.json({ ...videosBefore(videos, before), page, storageRequest })
})

/** PUT …/videos/:videoId (the church PC): a livestream's video, new or changed. */
churchVideos.put('/sync/churches/:churchId/videos/:videoId', async (c) => {
  const { store, who, church, hub } = await videosCaller(c)
  if (!who.isServer) throw new SyncError(403, 'forbidden', 'Only the church PC publishes videos')
  const video = parseVideo(readVideoId(c.req.param('videoId')), await readJsonBody(c, BODY_MAX_BYTES))
  await keepVideo(store, hub, church.id, video)
  return c.body(null, 204)
})

/** DELETE …/videos/:videoId: off the hub (its files stay in the church's storage). */
churchVideos.delete('/sync/churches/:churchId/videos/:videoId', async (c) => {
  const { store, church, hub } = await videosCaller(c)
  await removeVideo(store, hub, church.id, readVideoId(c.req.param('videoId')))
  return c.body(null, 204)
})

/** POST …/video-page: a new link to the secret page; the one before stops at once. */
churchVideos.post('/sync/churches/:churchId/video-page', async (c) => {
  const { store, church, hub } = await videosCaller(c)
  return c.json({ page: await setVideoPage(store, hub, church.id, true) })
})

/** DELETE …/video-page: the secret page is off. */
churchVideos.delete('/sync/churches/:churchId/video-page', async (c) => {
  const { store, church, hub } = await videosCaller(c)
  await setVideoPage(store, hub, church.id, false)
  return c.body(null, 204)
})

/** Emails the admin about a new request; the panel lists it whether or not the email goes out. */
async function tellAdmin(env: Bindings, church: ChurchState, request: StorageRequest) {
  if (!isEmailConfigured(env)) return
  const settings = emailSettings(env)
  if (!settings.alertTo) return
  await sendEmail(settings, storageRequestEmail(settings.alertTo, churchName(church), request))
}

/** POST …/storage-request { contact, note? }: the church asks us for storage. */
churchVideos.post('/sync/churches/:churchId/storage-request', async (c) => {
  const { store, who, church } = await videosCaller(c)
  const input = parseStorageRequest(await readJsonBody(c, BODY_MAX_BYTES))
  const { request, isNew } = await requestStorage(store, church, who.userId, input)
  // One email per request that waits, however often it is sent again.
  if (isNew) await tellAdmin(c.env, church, request)
  return c.json({ storageRequest: request })
})

/** The hub's live channels, or 503 where there are none (the Worker). */
async function openStream(
  c: VideosContext,
  channel: string,
  atMost: number
): Promise<SharedScreenHub> {
  const hub = c.env.SHARED_SCREENS_HUB
  if (!hub) throw new SyncError(503, 'not_available', 'Live updates need the Node runtime')
  if ((await hub.viewers(channel)) >= atMost) {
    c.header('Retry-After', '30')
    throw new SyncError(429, 'rate_limited', 'As many pages are open as it takes')
  }
  return hub
}

/** GET /videos/:videoId (anyone with its address): the one video. */
churchVideos.get('/videos/:videoId', async (c) => {
  const refused = await refuseOverLimit(c, `video:${clientIp(c)}`)
  if (refused) return refused
  return c.json(await readPublicVideo(createSyncStore(c.env), readVideoId(c.req.param('videoId'))))
})

/** GET /videos/:videoId/events: the same, live (streamVideo). */
churchVideos.get('/videos/:videoId/events', async (c) => {
  const refused = await refuseOverLimit(c, `video:${clientIp(c)}`)
  if (refused) return refused
  const store = createSyncStore(c.env)
  const { id } = await readPublicVideo(store, readVideoId(c.req.param('videoId')))
  return streamVideo(c, store, await openStream(c, videoChannels.video(id), MAX_WATCHERS), id)
})

/** Whose secret page the call's token opens (`Authorization: Bearer vp_…`), or the 429 to answer. */
async function pageCaller(c: VideosContext) {
  const refused = await refuseOverLimit(c, `video-page:${clientIp(c)}`, c.env.VIDEO_LISTS_RATE_LIMITER)
  if (refused) return refused
  const store = createSyncStore(c.env)
  const token = c.req.header('Authorization')?.match(/^Bearer\s+(\S+)$/)?.[1] ?? ''
  return { store, token, churchId: await openVideoPage(store, token) }
}

/** GET /video-page/events: the secret page, live, with the newest videos (streamVideoPage). */
churchVideos.get('/video-page/events', async (c) => {
  const caller = await pageCaller(c)
  if (caller instanceof Response) return caller
  const { store, token, churchId } = caller
  const hub = await openStream(c, videoChannels.page(churchId), MAX_PAGE_WATCHERS)
  return streamVideoPage(c, store, hub, churchId, token)
})

/** GET /video-page/videos?before: the secret page's older videos. */
churchVideos.get('/video-page/videos', async (c) => {
  const caller = await pageCaller(c)
  if (caller instanceof Response) return caller
  const before = readBefore(c.req.query('before'))
  const { videos, page } = await readChurchVideos(caller.store, caller.churchId)
  if (page?.token !== caller.token) throw refuseLink()
  return c.json(videosBefore(videos, before))
})

export default churchVideos
