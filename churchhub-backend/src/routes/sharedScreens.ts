import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { proxyBucketObject } from '../cdn/proxyBucketObject'
import { authorizePublisher } from '../sharedScreens/authorizePublisher'
import {
  BLOB_HASH_PATTERN,
  BLOB_MAX_BYTES,
  CHANNEL_PATTERN,
  MAX_VIEWERS,
  MEDIA_HASH_PATTERN,
  MEDIA_KEY_PATTERN,
  REVOKED_TTL,
  SNAPSHOT_MAX_BYTES,
  STATE_TTL,
} from '../sharedScreens/constants'
import { refuseOverLimit } from '../sharedScreens/refuseOverLimit'
import { blobHash } from '../sharedScreens/sharedScreenChannel'
import { sharedScreenKeys } from '../sharedScreens/sharedScreenKeys'
import { readExpiresAt, stateTtl } from '../sharedScreens/stateTtl'
import { storeId } from '../sharedScreens/storeId'
import { streamSharedScreen } from '../sharedScreens/streamSharedScreen'
import type { HubMessage } from '../sharedScreens/types'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

/**
 * The shared screens' relay (T-3028): a church PC shares one of its screens
 * by a link, and everyone holding it watches that screen live in a browser.
 * The PC sends one stream of small snapshots (ids and slide positions) and
 * the blobs they point at (a song's slides, the screen's settings), each
 * once, by its content's hash; the relay keeps the newest snapshot and fans
 * it out to every viewer, so the PC's load doesn't grow with them.
 * - the PC holds the channel's publish key (`Authorization: Bearer`);
 * - a viewer holds the channel id alone, and can only read.
 * Needs a hub (the Node runtime); on the Worker it answers 503.
 */
const sharedScreens = new Hono<{ Bindings: Bindings }>()

type SharedScreenContext = Context<{ Bindings: Bindings }>

const limit = (maxSize: number) =>
  bodyLimit({
    maxSize,
    onError: (c) => c.json({ error: 'Request is too large' }, 413),
  })

/** The channel in the path, or null when it can't be one. */
function channelOf(c: SharedScreenContext): string | null {
  const channel = c.req.param('channel')
  return channel && CHANNEL_PATTERN.test(channel) ? channel : null
}

const unknownChannel = (c: SharedScreenContext) =>
  c.json({ error: 'No such shared screen' }, 404)

const unavailable = (c: SharedScreenContext) =>
  c.json({ error: 'Shared screens need the Node runtime', code: 'not_available' }, 503)

/**
 * Why the channel no longer shows anything, or null while it does. With
 * `failClosed`, a channel the relay holds no snapshot of (never shown,
 * expired, or gone) has ended too (`unknown`).
 */
async function endedReason(
  c: SharedScreenContext,
  channel: string,
  { failClosed = false } = {}
) {
  const kv = c.env.SIGNALING_KV
  const revoked = await kv.get(sharedScreenKeys.revoked(channel))
  if (revoked) return 'revoked'
  const stored = await kv.get(sharedScreenKeys.snapshot(channel))
  if (!stored) return failClosed ? 'unknown' : null
  const expiresAt = readExpiresAt(JSON.parse(stored))
  return expiresAt !== null && expiresAt <= Date.now() ? 'expired' : null
}

/**
 * When a channel's link stops working (epoch ms, null for never): the
 * earlier of what the PC says and what its snapshot says, so a later
 * expiry never outlives the link.
 */
async function linkExpiresAt(
  c: SharedScreenContext,
  channel: string,
  sent: number | null
): Promise<number | null> {
  const stored = await c.env.SIGNALING_KV.get(sharedScreenKeys.snapshot(channel))
  const known = stored ? readExpiresAt(JSON.parse(stored)) : null
  if (sent === null) return known
  return known === null ? sent : Math.min(sent, known)
}

/** The publisher's checks: a channel, its key, within the limit. */
async function publisherChannel(
  c: SharedScreenContext
): Promise<{ channel: string } | { refused: Response }> {
  const channel = channelOf(c)
  if (!channel) return { refused: unknownChannel(c) }
  const refused =
    (await authorizePublisher(c, channel)) ??
    (await refuseOverLimit(c, `ss-publish:${channel}`))
  return refused ? { refused } : { channel }
}

/**
 * PUT /shared-screens/:channel/blobs/:hash (the PC)
 * Keeps one blob, whose id is the hash of its text. Answers 204.
 */
sharedScreens.put(
  '/shared-screens/:channel/blobs/:hash',
  limit(BLOB_MAX_BYTES),
  async (c) => {
    const checked = await publisherChannel(c)
    if ('refused' in checked) return checked.refused
    const hash = c.req.param('hash')
    const text = await c.req.text()
    if (!BLOB_HASH_PATTERN.test(hash) || (await blobHash(text)) !== hash) {
      return c.json({ error: 'The hash is not the body’s' }, 400)
    }
    await c.env.SIGNALING_KV.put(sharedScreenKeys.blob(checked.channel, hash), text, {
      expirationTtl: STATE_TTL,
    })
    return c.body(null, 204)
  }
)

/**
 * GET /shared-screens/:channel/blobs/:hash (a viewer)
 * One blob. It never changes, so browsers keep it.
 */
sharedScreens.get('/shared-screens/:channel/blobs/:hash', async (c) => {
  const channel = channelOf(c)
  const hash = c.req.param('hash')
  if (!channel || !BLOB_HASH_PATTERN.test(hash)) return unknownChannel(c)
  const text = await c.env.SIGNALING_KV.get(sharedScreenKeys.blob(channel, hash))
  if (text === null) return c.json({ error: 'No such blob' }, 404)
  c.header('Cache-Control', 'public, max-age=31536000, immutable')
  c.header('Content-Type', 'application/json')
  return c.body(text)
})

/**
 * PUT /shared-screens/:channel/media/:hash (the PC)
 * Body: { key, expiresAt }, the church's bucket object of a gallery file
 * the screen shows (`churches/<id>-<secret>/media/<hash>`) and when the
 * link stops working (epoch ms, null for never). Viewers then read it from
 * here (GET), never learning the church's secret path; it is kept no
 * longer than the link works (nor than its snapshot says). Answers 204;
 * 410 once the link has expired.
 */
sharedScreens.put('/shared-screens/:channel/media/:hash', limit(1024), async (c) => {
  const checked = await publisherChannel(c)
  if ('refused' in checked) return checked.refused
  const hash = c.req.param('hash')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as {
    key?: unknown
    expiresAt?: unknown
  }
  const named = typeof body.key === 'string' ? body.key.match(MEDIA_KEY_PATTERN) : null
  if (!MEDIA_HASH_PATTERN.test(hash) || named?.[1] !== hash) {
    return c.json({ error: 'Not a gallery file of this hash' }, 400)
  }
  const expiresAt = await linkExpiresAt(c, checked.channel, readExpiresAt(body))
  if (expiresAt !== null && expiresAt <= Date.now()) {
    return c.json({ error: 'This shared screen ended', code: 'expired' }, 410)
  }
  await c.env.SIGNALING_KV.put(sharedScreenKeys.media(checked.channel, hash), body.key as string, {
    expirationTtl: stateTtl(expiresAt, STATE_TTL),
  })
  return c.body(null, 204)
})

/**
 * A shared screen's files are its viewers' alone, for as long as the link
 * works: no shared cache may keep them past a revoke or an expiry.
 */
const SHARED_MEDIA_CACHE = 'private, no-store'

/**
 * GET|HEAD /shared-screens/:channel/media/:hash (a viewer)
 * A gallery file the screen shows, read from the church's bucket and
 * passed on (Range, nosniff, never cached by a shared cache): only what
 * its PC named for this channel, checked on every request: 410 once the
 * link is revoked or expired, or the relay holds no snapshot of it.
 */
sharedScreens.on(['GET', 'HEAD'], '/shared-screens/:channel/media/:hash', async (c) => {
  const channel = channelOf(c)
  const hash = c.req.param('hash')
  if (!channel || !MEDIA_HASH_PATTERN.test(hash)) return unknownChannel(c)
  if (await endedReason(c, channel, { failClosed: true })) {
    return c.json({ error: 'This shared screen ended' }, 410)
  }
  const key = await c.env.SIGNALING_KV.get(sharedScreenKeys.media(channel, hash))
  if (!key || !MEDIA_KEY_PATTERN.test(key)) return c.json({ error: 'No such file' }, 404)
  return proxyBucketObject(c, key, { cacheControl: SHARED_MEDIA_CACHE })
})

/**
 * PUT /shared-screens/:channel/snapshot (the PC)
 * What the screen shows now: kept as the newest, and sent to every viewer.
 * Returns: { viewers: number, store: string }; the PC sends its blobs again
 * when `store` changed (the relay lost what it kept).
 */
sharedScreens.put('/shared-screens/:channel/snapshot', limit(SNAPSHOT_MAX_BYTES), async (c) => {
  const hub = c.env.SHARED_SCREENS_HUB
  if (!hub) return unavailable(c)
  const checked = await publisherChannel(c)
  if ('refused' in checked) return checked.refused
  const { channel } = checked
  const text = await c.req.text()
  const snapshot = (() => {
    try {
      return JSON.parse(text) as unknown
    } catch {
      return null
    }
  })()
  if (!snapshot || typeof snapshot !== 'object') {
    return c.json({ error: 'A snapshot is a JSON object' }, 400)
  }
  const kv = c.env.SIGNALING_KV
  // A link revoked here stays revoked: a new one has its own channel.
  if (await kv.get(sharedScreenKeys.revoked(channel))) {
    return c.json({ error: 'This shared screen was revoked', code: 'revoked' }, 410)
  }
  await kv.put(sharedScreenKeys.snapshot(channel), text, {
    expirationTtl: stateTtl(readExpiresAt(snapshot), STATE_TTL),
  })
  const message: HubMessage = { type: 'snapshot', snapshot: text }
  await hub.publish(channel, JSON.stringify(message))
  // The blobs it carries along are kept too, for viewers who join later.
  await keepInlineBlobs(kv, channel, snapshot)
  return c.json({ viewers: await hub.viewers(channel), store: await storeId(kv) })
})

/** Keeps the blobs a snapshot carries (`inline`), each under its own hash only. */
async function keepInlineBlobs(kv: KVNamespace, channel: string, snapshot: object) {
  const inline = (snapshot as { inline?: unknown }).inline
  if (!inline || typeof inline !== 'object') return
  for (const [hash, text] of Object.entries(inline)) {
    if (typeof text !== 'string' || !BLOB_HASH_PATTERN.test(hash)) continue
    if ((await blobHash(text)) !== hash) continue
    await kv.put(sharedScreenKeys.blob(channel, hash), text, { expirationTtl: STATE_TTL })
  }
}

/**
 * GET /shared-screens/:channel/viewers (the PC)
 * Returns: { viewers: number }, watching now.
 */
sharedScreens.get('/shared-screens/:channel/viewers', async (c) => {
  const hub = c.env.SHARED_SCREENS_HUB
  if (!hub) return unavailable(c)
  const checked = await publisherChannel(c)
  if ('refused' in checked) return checked.refused
  return c.json({ viewers: await hub.viewers(checked.channel) })
})

/**
 * DELETE /shared-screens/:channel (the PC)
 * Revokes the link: its viewers are told at once, and it never opens again.
 */
sharedScreens.delete('/shared-screens/:channel', async (c) => {
  const checked = await publisherChannel(c)
  if ('refused' in checked) return checked.refused
  const { channel } = checked
  const kv = c.env.SIGNALING_KV
  await kv.put(sharedScreenKeys.revoked(channel), '1', { expirationTtl: REVOKED_TTL })
  await kv.delete(sharedScreenKeys.snapshot(channel))
  const message: HubMessage = { type: 'end', reason: 'revoked' }
  await c.env.SHARED_SCREENS_HUB?.publish(channel, JSON.stringify(message))
  return c.body(null, 204)
})

/**
 * GET /shared-screens/:channel/events (a viewer)
 * The live stream (streamSharedScreen). 410 { reason } once the link is
 * revoked or expired; 429 when the screen has as many viewers as it takes.
 */
sharedScreens.get('/shared-screens/:channel/events', async (c) => {
  const channel = channelOf(c)
  if (!channel) return unknownChannel(c)
  const refused = await refuseOverLimit(c, `ss-view:${clientIp(c)}`)
  if (refused) return refused
  const hub = c.env.SHARED_SCREENS_HUB
  if (!hub) return unavailable(c)
  const reason = await endedReason(c, channel)
  if (reason) return c.json({ error: 'This shared screen has ended', reason }, 410)
  if ((await hub.viewers(channel)) >= MAX_VIEWERS) {
    c.header('Retry-After', '30')
    return c.json({ error: 'This screen has as many viewers as it takes' }, 429)
  }
  return streamSharedScreen(c, hub, c.env.SIGNALING_KV, channel)
})

export default sharedScreens
