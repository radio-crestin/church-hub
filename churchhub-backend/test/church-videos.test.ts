import { beforeEach, expect, test } from 'bun:test'
import { LIST_HOLDS, MAX_PAGE_WATCHERS, MAX_WAITING, SHOWN_AT_ONCE } from '../src/churchVideos/constants'
import { listStorageRequests, finishStorageRequest } from '../src/churchVideos/listStorageRequests'
import { updateChurchVideos } from '../src/churchVideos/updateChurchVideos'
import { videoChannels } from '../src/churchVideos/videoKeys'
import { videosThatFit } from '../src/churchVideos/videosThatFit'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { createMemoryHub } from '../src/sharedScreens/createMemoryHub'
import { addDevice } from '../src/sync/addDevice'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import { call, church, live, send, useLiveHarness, user } from './support/liveHarness'
import { readEvents } from './support/readEvents'

/**
 * A church's livestream videos on the hub (T-366): the PC publishes them,
 * anyone with a video's address gets that one alone, and the secret page
 * opens only by its current link and hears of a new video at once.
 */

useLiveHarness()
beforeEach(() => {
  live.env.SHARED_SCREENS_HUB = createMemoryHub()
})

const id = (digit: string) => digit.repeat(32)
const video = (over: object = {}) => ({
  title: 'Sunday service',
  startedAt: 1_766_000_000_000,
  endedAt: null,
  hlsUrl: 'https://videos.church.test/live/one/index.m3u8',
  posterUrl: null,
  ...over,
})

/** A church with a device whose user runs the livestream. */
async function streamingChurch() {
  const made = await church()
  const store = createSyncStore(live.env)
  const pc = await authenticate(store, await readChurch(store, made.churchId), `Bearer ${made.pc}`)
  await commitChanges(store, pc, [user('streamer', ['livestream.use'])], 40, (await readChurch(store, made.churchId))!)
  const { token } = await addDevice(store, made.churchId, { userId: 'streamer', name: 'phone' })
  const base = `/sync/churches/${made.churchId}`
  const publish = (videoId: string, body: object, by = made.pc) =>
    send(`${base}/videos/${videoId}`, 'PUT', by, body)
  return { ...made, streamer: token, base, publish }
}

const openPage = (token: string) => call('/video-page/events', {}, token)
const newLink = async (base: string, token: string) => {
  const response = await send(`${base}/video-page`, 'POST', token)
  expect(response.status).toBe(200)
  return ((await response.json()) as { page: { token: string } }).page.token
}

test('a published video opens by its address, live and afterwards, and names nothing else of the church', async () => {
  const { churchId, publish } = await streamingChurch()
  expect((await publish(id('a'), video())).status).toBe(204)
  await publish(id('b'), video({ title: 'Secret rehearsal' }))

  const watched = await call(`/videos/${id('a')}/events`)
  const events = readEvents(watched)
  const first = await events.next()
  expect(first.event).toBe('video')
  expect(first.data).toEqual({ id: id('a'), ...video(), church: null })

  await publish(id('a'), video({ endedAt: 1_766_000_007_000 }))
  expect((await events.next()).data.endedAt).toBe(1_766_000_007_000)
  await events.cancel()

  const text = await (await call(`/videos/${id('a')}`)).text()
  expect(text).not.toContain(churchId)
  expect(text).not.toContain('Secret rehearsal')
  expect(text).not.toContain(id('b'))
  expect((await call(`/videos/${id('c')}`)).status).toBe(404)
})

test('only the church PC publishes, only who runs the livestream manages, and no church takes another’s video', async () => {
  const one = await streamingChurch()
  const two = await streamingChurch()
  expect((await one.publish(id('a'), video(), one.streamer)).status).toBe(403)
  expect((await one.publish(id('a'), video())).status).toBe(204)
  expect((await two.publish(id('a'), video({ title: 'Taken over' }))).status).toBe(409)
  expect(((await (await call(`/videos/${id('a')}`)).json()) as { title: string }).title).toBe('Sunday service')

  for (const [path, method] of [
    ['/videos', 'GET'],
    [`/videos/${id('a')}`, 'DELETE'],
    ['/video-page', 'POST'],
    ['/video-page', 'DELETE'],
    ['/storage-request', 'POST'],
  ] as const) {
    const body = method === 'POST' ? { contact: 'x' } : undefined
    expect((await send(one.base + path, method, one.operator, body)).status).toBe(403)
    expect((await send(one.base + path, method, two.streamer, body)).status).toBe(401)
  }
  expect((await send(`${two.base}/videos/${id('a')}`, 'DELETE', two.streamer)).status).toBe(404)
  expect((await call(`/videos/${id('a')}`)).status).toBe(200)
})

test('a visitor’s page costs one small read, however many videos the church has, and nothing more when it changes', async () => {
  const { publish } = await streamingChurch()
  await publish(id('a'), video())
  await publish(id('b'), video({ title: 'Evening' }))

  const reads: string[] = []
  const answer = live.s3.handle.bind(live.s3)
  live.s3.handle = (request) => {
    const { pathname } = new URL(request.url)
    if (request.method === 'GET' && pathname.includes('church-videos/')) reads.push(pathname.split('church-videos/')[1])
    return answer(request)
  }
  const own = `by-id/${id('a')}.bin`
  expect((await call(`/videos/${id('a')}`)).status).toBe(200)
  expect(reads).toEqual([own])

  const pages = await Promise.all([1, 2, 3].map(async () => readEvents(await call(`/videos/${id('a')}/events`))))
  await Promise.all(pages.map((page) => page.next()))
  expect(new Set(reads)).toEqual(new Set([own]))

  reads.length = 0
  await publish(id('a'), video({ title: 'Morning' }))
  for (const page of pages) {
    expect((await page.next()).data.title).toBe('Morning')
    await page.cancel()
  }
  expect(reads.filter((read) => read === own)).toEqual([own])
})

/** `count` videos of a list, newest first, each as big as one may be (`usual`: as big as they are). */
const listOf = (count: number, usual = false) =>
  Array.from({ length: count }, (_, index) => ({
    id: (count - index).toString(16).padStart(32, '0'),
    title: usual ? 'Serviciu divin' : '亂'.repeat(200),
    startedAt: count - index,
    endedAt: null,
    posterUrl: `https://videos.church.test/${'x'.repeat(usual ? 160 : 900)}`,
  }))
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

test('a church’s list never outgrows its size: the oldest videos leave it', () => {
  const kept = videosThatFit(listOf(3000), LIST_HOLDS)
  expect(bytes(kept)).toBeLessThan(LIST_HOLDS.bytes * 1.01)
  expect(kept.length).toBeGreaterThan(400)
  expect(kept).toEqual(listOf(3000).slice(0, kept.length))
  expect(videosThatFit(listOf(3000, true), LIST_HOLDS).length).toBe(LIST_HOLDS.count)
})

test('a full list is never sent at once: the newest videos, then the older ones on request, each once', async () => {
  const { base, churchId, streamer, pc } = await streamingChurch()
  const token = await newLink(base, streamer)
  const list = [...listOf(400), ...listOf(100, true).map((one) => ({ ...one, id: `f${one.id.slice(1)}`, startedAt: -one.startedAt }))]
    .map((one) => ({ ...one, startedAt: one.startedAt + 1000 }))
    .sort((a, b) => b.startedAt - a.startedAt)
  await updateChurchVideos(createSyncStore(live.env), churchId, (record) => ({ ...record, videos: list }))

  type Shown = { videos: { id: string; startedAt: number }[]; hasOlder: boolean }
  const readAll = async (first: Shown, more: (before: number) => Promise<Response>) => {
    const seen = [first]
    while (seen.at(-1)!.hasOlder) seen.push((await (await more(seen.at(-1)!.videos.at(-1)!.startedAt)).json()) as Shown)
    for (const shown of seen) {
      expect(bytes(shown.videos)).toBeLessThan(SHOWN_AT_ONCE.bytes * 1.01)
      expect(shown.videos.length).toBeLessThanOrEqual(SHOWN_AT_ONCE.count)
    }
    return seen.flatMap((shown) => shown.videos.map((one) => one.id))
  }
  const page = readEvents(await openPage(token))
  const { data } = await page.next()
  await page.cancel()
  const ids = list.map((one) => one.id)
  expect(await readAll(data as unknown as Shown, (before) => call(`/video-page/videos?before=${before}`, {}, token))).toEqual(ids)
  const newest = (await (await call(`${base}/videos`, {}, pc)).json()) as Shown
  expect(await readAll(newest, (before) => call(`${base}/videos?before=${before}`, {}, pc))).toEqual(ids)

  expect((await call('/video-page/videos?before=soon', {}, token)).status).toBe(400)
  await newLink(base, streamer)
  expect((await call('/video-page/videos', {}, token)).status).toBe(401)
})

test('an open page that reads nothing is sent only so many changes: when it reads again it ends, and opens anew as things are', async () => {
  const { base, publish, streamer } = await streamingChurch()
  const token = await newLink(base, streamer)
  const asleep = readEvents(await openPage(token))
  const last = MAX_WAITING + 5
  for (let take = 1; take <= last; take++) await publish(id('a'), video({ title: `Take ${take}` }))

  const readToEnd = async () => {
    for (let read = 0; read < last; read++) await asleep.next()
  }
  await expect(readToEnd()).rejects.toThrow('the stream ended')
  const again = readEvents(await openPage(token))
  expect((await again.next()).data.videos).toMatchObject([{ title: `Take ${last}` }])
  await again.cancel()
})

test('one address reads whole lists only so often, and watches videos all the same', async () => {
  const { base, publish, streamer } = await streamingChurch()
  await publish(id('a'), video())
  const token = await newLink(base, streamer)
  live.env.VIDEO_LISTS_RATE_LIMITER = createMemoryRateLimiter({ limit: 1, periodSeconds: 60 })
  expect((await call(`${base}/videos`, {}, streamer)).status).toBe(200)
  expect((await call(`${base}/videos`, {}, streamer)).status).toBe(429)
  expect((await call('/video-page/videos', {}, token)).status).toBe(200)
  expect((await openPage(token)).status).toBe(429)
  expect((await call(`/videos/${id('a')}`)).status).toBe(200)
})

test('an address a browser must not load is refused', async () => {
  const { publish } = await streamingChurch()
  for (const hlsUrl of ['javascript:alert(1)', 'http://videos.church.test/x.m3u8', 'https://key:secret@x.test/a', '', 7]) {
    expect((await publish(id('a'), video({ hlsUrl }))).status).toBe(400)
  }
  // Its length as it is kept: percent-encoded, nine times what is sent.
  const wide = `https://videos.church.test/${'亂'.repeat(200)}`
  expect((await publish(id('a'), video({ posterUrl: wide }))).status).toBe(400)
  expect((await publish('not-an-id', video())).status).toBe(404)
  expect((await publish(id('a'), video({ endedAt: 5 }))).status).toBe(400)
})

test('the secret page lists every video and hears of a new, a changed and a removed one, without their storage addresses', async () => {
  const { base, publish, streamer } = await streamingChurch()
  await publish(id('a'), video())
  const events = readEvents(await openPage(await newLink(base, streamer)))
  const first = await events.next()
  expect(first.event).toBe('videos')
  expect((first.data.videos as { id: string }[]).map((listed) => listed.id)).toEqual([id('a')])
  expect(JSON.stringify(first.data)).not.toContain('m3u8')

  await publish(id('b'), video({ title: 'Evening', startedAt: 1_766_000_100_000 }))
  const added = await events.next()
  expect([added.event, added.data.id, added.data.title]).toEqual(['video', id('b'), 'Evening'])
  expect(JSON.stringify(added.data)).not.toContain('m3u8')

  expect((await send(`${base}/videos/${id('a')}`, 'DELETE', streamer)).status).toBe(204)
  expect(await events.next()).toEqual({ event: 'removed', data: { id: id('a') } })
  expect((await call(`/videos/${id('a')}`)).status).toBe(404)
  // Taken off while live: the PC publishing its end doesn't bring it back.
  expect((await publish(id('a'), video({ endedAt: 1_766_000_007_000 }))).status).toBe(410)
  expect((await call(`/videos/${id('a')}`)).status).toBe(404)
  expect((await send(`${base}/videos/${id('a')}`, 'DELETE', streamer)).status).toBe(404)
  await events.cancel()
})

test('a replaced or turned off link stops at once: its open pages end, and it opens nothing again', async () => {
  const { base, streamer, publish } = await streamingChurch()
  await publish(id('a'), video())
  const first = await newLink(base, streamer)
  const opened = readEvents(await openPage(first))
  await opened.next()

  const second = await newLink(base, streamer)
  expect(second).not.toBe(first)
  expect((await opened.next()).event).toBe('end')
  expect((await openPage(first)).status).toBe(401)

  const current = readEvents(await openPage(second))
  expect((await current.next()).event).toBe('videos')
  expect((await send(`${base}/video-page`, 'DELETE', streamer)).status).toBe(204)
  expect((await current.next()).event).toBe('end')
  expect((await openPage(second)).status).toBe(401)
  for (const token of ['', 'vp_short', id('a')]) expect((await openPage(token)).status).toBe(401)

  // The watch address is its own: turning the page off doesn't stop it.
  expect((await call(`/videos/${id('a')}`)).status).toBe(200)
})

test('the secret page opens only so many times at once', async () => {
  const { churchId, base, streamer } = await streamingChurch()
  const token = await newLink(base, streamer)
  const hub = live.env.SHARED_SCREENS_HUB!
  const open = Array.from({ length: MAX_PAGE_WATCHERS }, () => hub.subscribe(videoChannels.page(churchId), () => {}))
  expect((await openPage(token)).status).toBe(429)
  open[0]()
  const page = await openPage(token)
  expect(page.status).toBe(200)
  await page.body?.cancel()
})

test('a request for storage reaches the admins with who asked, until they mark it done', async () => {
  const { base, churchId, streamer } = await streamingChurch()
  expect((await send(`${base}/storage-request`, 'POST', streamer, { contact: ' ' })).status).toBe(400)
  const sent = await send(`${base}/storage-request`, 'POST', streamer, { contact: 'ana@church.test', note: 'Two services' })
  expect(sent.status).toBe(200)

  const store = createSyncStore(live.env)
  const [waiting, ...others] = await listStorageRequests(store)
  expect(others).toEqual([])
  expect(waiting).toMatchObject({ churchId, church: 'Church PC', contact: 'ana@church.test', note: 'Two services', requestedBy: 'streamer' })

  await finishStorageRequest(store, churchId)
  expect(await listStorageRequests(store)).toEqual([])
  const seen = (await (await send(`${base}/videos`, 'GET', streamer)).json()) as { storageRequest: { doneAt: number } }
  expect(seen.storageRequest.doneAt).toBeGreaterThan(0)
})
