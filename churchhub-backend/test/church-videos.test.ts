import { beforeEach, expect, test } from 'bun:test'
import { listStorageRequests, finishStorageRequest } from '../src/churchVideos/listStorageRequests'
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

test('an address a browser must not load is refused', async () => {
  const { publish } = await streamingChurch()
  for (const hlsUrl of ['javascript:alert(1)', 'http://videos.church.test/x.m3u8', 'https://key:secret@x.test/a', '', 7]) {
    expect((await publish(id('a'), video({ hlsUrl }))).status).toBe(400)
  }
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
