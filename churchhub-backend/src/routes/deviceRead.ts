import { type Context, Hono } from 'hono'
import { FORWARDED_HEADERS, PUBLIC_HEADERS, proxyBucketObject } from '../cdn/proxyBucketObject'
import { requestLogger } from '../middleware/requestLogger'
import { adminDeviceCheck } from '../sync/adminDeviceCheck'
import { bibleKey, readBibleIndex } from '../sync/bibles/bibleIndex'
import { churchPrefix } from '../sync/churchPrefix'
import { handleSyncError } from '../sync/handleSyncError'
import { bytesToBase64url } from '../sync/owner/base64url'
import { mediaKey, readMediaIndex } from '../sync/media/mediaIndex'
import { readDeviceFile } from '../sync/read/readDeviceFile'
import { readingDevice } from '../sync/read/readingDevice'
import type { ReadPart, ReadView } from '../sync/read/readView'
import { rightsHead } from '../sync/read/rightsHead'
import { createSyncStore } from '../sync/state/createSyncStore'
import type { Bindings } from '../types'

/**
 * GET /sync/read/<church>/<device>/<signature>/…: the church's library as
 * one device may read it now (deviceReadUrl): head.json, the snapshot and
 * segments it lists, the media its pages show and the church's Bibles. The address is the
 * device's own, so a revoked device or a removed user reads nothing from
 * the next request, and a right taken away takes its rows with it.
 */
const deviceRead = new Hono<{ Bindings: Bindings }>()
const READ = '/sync/read/:churchId/:deviceId/:signature'
/** Kept by the device's own browser, by nothing in between. */
const PRIVATE_IMMUTABLE = 'private, max-age=31536000, immutable'
/** Whoever shows songs, programs or the screens shows their pictures. */
const SHOW_MEDIA: ReadPart[] = ['songs', 'programs', 'screens', 'live']

type ReadContext = Context<{ Bindings: Bindings }>

deviceRead.onError(handleSyncError)
deviceRead.use(`${READ}/*`, requestLogger())

/** The device's app is on another origin (the phone's, a church's own web app). */
deviceRead.options(`${READ}/*`, (c) =>
  c.body(null, 204, {
    ...PUBLIC_HEADERS,
    'Access-Control-Allow-Methods': 'GET, HEAD',
    'Access-Control-Allow-Headers': FORWARDED_HEADERS.join(', '),
    'Access-Control-Max-Age': '86400',
  })
)

const nothing = (c: ReadContext) =>
  c.json({ error: 'Nothing to read here', code: 'not_found' }, 404, {
    ...PUBLIC_HEADERS,
    'Cache-Control': 'no-store',
  })

const reader = (c: ReadContext, options?: { latest: boolean }) => {
  const store = createSyncStore(c.env)
  const { churchId = '', deviceId = '', signature = '' } = c.req.param()
  const address = { churchId, deviceId, signature }
  return readingDevice(store, address, adminDeviceCheck(c.env), options).then(
    (reading) => reading && { store, ...reading }
  )
}

const showsMedia = (view: ReadView) => SHOW_MEDIA.some((part) => view.parts.has(part))

/** JSON the device asks for again each time, answered 304 while it holds. */
async function revalidated(c: ReadContext, value: unknown) {
  const body = JSON.stringify(value)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  const etag = `"${bytesToBase64url(new Uint8Array(digest))}"`
  const headers = { ...PUBLIC_HEADERS, ETag: etag, 'Cache-Control': 'private, no-cache' }
  if (c.req.header('If-None-Match')?.includes(etag)) return c.body(null, 304, headers)
  return c.body(body, 200, { ...headers, 'Content-Type': 'application/json' })
}

deviceRead.get(`${READ}/head.json`, async (c) => {
  const reading = await reader(c)
  return reading ? revalidated(c, rightsHead(reading.state, reading.view)) : nothing(c)
})

deviceRead.get(`${READ}/:kind{snap|log}/:name`, async (c) => {
  const file = `${c.req.param('kind')}/${c.req.param('name')}`
  let reading = await reader(c)
  // Written a moment ago by another process: this one's memory is behind.
  if (reading && Number.parseInt(c.req.param('name'), 10) > reading.state.seq) {
    reading = await reader(c, { latest: true })
  }
  const bytes = reading && (await readDeviceFile(reading.store, reading.state, reading.view, file))
  if (!bytes) return nothing(c)
  return c.body(bytes, 200, {
    ...PUBLIC_HEADERS,
    'Content-Type': 'application/gzip',
    // By its device's rights of now, which the name doesn't say.
    'Cache-Control': 'no-store',
  })
})

/** The gallery: its files' names only for who may open it. */
deviceRead.get(`${READ}/media/index.json`, async (c) => {
  const reading = await reader(c)
  if (!reading || !showsMedia(reading.view)) return nothing(c)
  const { store, state, view } = reading
  const { index } = await readMediaIndex(store.bucket, churchPrefix(state.id, state.pathSecret))
  if (view.parts.has('screens')) return revalidated(c, { ...index, pending: {} })
  const media = Object.entries(index.media).map(([id, { name: _name, ...entry }]) => [id, entry])
  return revalidated(c, { ...index, media: Object.fromEntries(media), pending: {} })
})

deviceRead.on(['GET', 'HEAD'], `${READ}/media/:hash{[0-9a-f]{64}}`, async (c) => {
  const reading = await reader(c)
  if (!reading || !showsMedia(reading.view)) return nothing(c)
  const prefix = churchPrefix(reading.state.id, reading.state.pathSecret)
  return proxyBucketObject(c, mediaKey(prefix, c.req.param('hash')), {
    cacheControl: PRIVATE_IMMUTABLE,
  })
})

/** The church's Bible translations; 403 to who may not open the Bible, who needs none. */
deviceRead.get(`${READ}/bibles/index.json`, async (c) => {
  const reading = await reader(c)
  if (!reading) return nothing(c)
  const { store, state, view } = reading
  if (!view.parts.has('bible')) return c.body(null, 403, PUBLIC_HEADERS)
  return revalidated(c, await readBibleIndex(store.bucket, churchPrefix(state.id, state.pathSecret)))
})

deviceRead.get(`${READ}/bibles/:hash{[0-9a-f]{64}}`, async (c) => {
  const reading = await reader(c)
  if (!reading?.view.parts.has('bible')) return nothing(c)
  const prefix = churchPrefix(reading.state.id, reading.state.pathSecret)
  return proxyBucketObject(c, bibleKey(prefix, c.req.param('hash')), {
    cacheControl: PRIVATE_IMMUTABLE,
  })
})

export default deviceRead
