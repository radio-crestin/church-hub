import { readFile } from 'node:fs/promises'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import {
  type Browser,
  type BrowserContext,
  expect as baseExpect,
  type FrameLocator,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { dragFinger } from './helpers/drag-finger'
import { FakeS3 } from './helpers/fake-s3'
import { BUCKET, HlsRig, PREFIX } from './helpers/hls-stream'
import { withDatabase } from './helpers/plain-secrets'
import { type PlayableHls, startPlayableHls } from './helpers/playable-hls'
import { PublicAppServer } from './helpers/public-app'
import { openSealed } from './helpers/sealed-secrets'
import { SyncService } from './helpers/sync-service'

/**
 * A church's livestreams on the hub (T-366), from the Live Stream page to
 * the people watching: a church without storage asks for some; with its own,
 * each livestream gets a watch address, whose page plays it as it happens
 * and its recording afterwards, with subtitles, also framed by another
 * website; the secret page shows every video, a new one by itself, and only
 * by its current link. The hub gives away no other video, no secret link and
 * no storage key, and stores no video. Real H.264 through the real uploader,
 * hub and web app; OBS, YouTube and both buckets stood in for.
 */

const VERSE = 'Fiindcă atât de mult a iubit Dumnezeu lumea'

const rig = new HlsRig()
/** The hub's own bucket, apart from the church's. */
const hubS3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const contexts: BrowserContext[] = []
let producer: PlayableHls | undefined
/** The Live Stream and Videos pages, signed in on the church's own app. */
let app: Page
/** The secret page as someone sent its link has it open, all along. */
let secretPage: Page
let secretUrl = ''
let watchUrl = ''

test.describe.configure({ mode: 'serial' })
test.setTimeout(300_000)
/** Pages, hub, uploader and ffmpeg share one busy machine. */
const expect = baseExpect.configure({ timeout: 30_000 })

async function openPage(
  browser: Browser,
  options: Parameters<Browser['newContext']>[0] = {},
): Promise<Page> {
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write'],
    ...options,
  })
  contexts.push(context)
  return context.newPage()
}

/** A visitor's page: no account, nothing kept from another page. */
async function visit(browser: Browser, url: string): Promise<Page> {
  const page = await openPage(browser)
  await page.goto(url)
  return page
}

const copied = (page: Page) =>
  page.evaluate(() => navigator.clipboard.readText())

type Watching = Page | FrameLocator

const videoState = (page: Watching) =>
  page
    .getByTestId('video-player')
    .locator('video')
    .evaluate((video: HTMLVideoElement) => ({
      time: video.currentTime,
      width: video.videoWidth,
      paused: video.paused,
    }))

/** Where something on the page is, to reach it with a mouse or a finger. */
async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('not on the page')
  return box
}

/** The picture is really playing: decoded, and its time goes on. */
async function expectPlaying(page: Watching): Promise<void> {
  await expect
    .poll(async () => (await videoState(page)).width, { timeout: 45_000 })
    .toBe(320)
  const before = (await videoState(page)).time
  await expect
    .poll(async () => (await videoState(page)).time)
    .toBeGreaterThan(before + 1)
}

/** Presses the big play button, unless the browser let it start alone. */
async function play(page: Watching): Promise<void> {
  const player = page.getByTestId('video-player')
  const start = page.getByTestId('player-start')
  await expect(player).toBeVisible()
  await expect(async () => {
    if (await start.isVisible()) await start.click({ timeout: 1000 })
    await expect(player).toHaveAttribute('data-playing', 'true', {
      timeout: 2000,
    })
  }).toPass({ timeout: 45_000 })
}

/** As long as the player shows its controls after the last touch. */
const CONTROLS_HIDE_MS = 3_000

const videoIdOf = (url: string) => new URL(url).pathname.split('/').pop() ?? ''

/** The livestream's video as the hub gives it to whoever watches. */
const published = async (): Promise<{ hlsUrl: string; posterUrl: string }> =>
  (await fetch(`${service.url}/videos/${videoIdOf(watchUrl)}`)).json()

/** Saves another public address for the church's bucket. */
async function savePublicAddress(publicBaseUrl: string): Promise<void> {
  const saved = await rig.api.put('/api/livestream/hls/config', {
    data: { ...rig.hlsConfig(true), publicBaseUrl },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
}

/** The church's CDN: another address of its bucket, which answers what the bucket does. */
const cdn = createServer((req, res) => {
  const { host: _host, ...headers } = req.headers
  const asked = request(
    `${rig.s3.endpoint}/${BUCKET}${req.url}`,
    { method: req.method, headers },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(res)
    },
  )
  asked.on('error', () => res.destroy())
  req.pipe(asked)
})

const publicAddresses = () => ({
  right: `${rig.s3.endpoint}/${BUCKET}`,
  other: `http://127.0.0.1:${(cdn.address() as AddressInfo).port}`,
})

/** Past livestreams, as the church PC published them, a day apart; their ids, newest first. */
async function publishOlder(count: number): Promise<string[]> {
  const church = withDatabase(rig.server.databasePath, (db) =>
    db.prepare('SELECT * FROM cloud_sync').get(),
  ) as Record<string, string>
  const token = openSealed(
    rig.server.databasePath,
    church.server_token,
    'cloud_sync.server_token',
  )
  const ids = Array.from({ length: count }, (_, index) =>
    String(index + 1).padStart(32, 'a'),
  )
  for (const [index, id] of ids.entries()) {
    const startedAt = Date.now() - (index + 1) * 86_400_000
    const put = await fetch(
      `${service.url}/sync/churches/${church.church_id}/videos/${id}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: `Serviciu divin ${index + 1}`,
          startedAt,
          endedAt: startedAt + 3_600_000,
          hlsUrl: `${rig.s3.endpoint}/${BUCKET}/${PREFIX}/past/index.m3u8`,
          posterUrl: null,
        }),
      },
    )
    expect(put.status).toBe(204)
  }
  return ids
}

/** How many CORS rules the church's bucket has. */
const corsRules = () =>
  rig.s3.corsRules.get(BUCKET)?.match(/<CORSRule>/g)?.length ?? 0

/** Every message the browser refused something with: its CSP and CORS ones. */
function refusals(page: Page): string[] {
  const seen: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') seen.push(message.text())
  })
  return seen
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(400_000)
  await hubS3.start()
  await new Promise<void>((done) => cdn.listen(0, '127.0.0.1', done))
  await service.start(hubS3.endpoint, { ALLOWED_ORIGINS: publicApp.url })
  await publicApp.start()
  await rig.start({
    CHURCH_HUB_SYNC_URL: service.url,
    CHURCH_HUB_BACKEND_URL: service.url,
    CHURCH_HUB_SIGNALING_URL: service.url,
    CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
  })
  app = await openPage(browser, {
    baseURL: rig.server.baseURL,
    storageState: await rig.api.storageState(),
  })
})

test.afterAll(async () => {
  test.setTimeout(120_000)
  for (const context of contexts) await context.close()
  await producer?.stop()
  await rig.dispose()
  await publicApp.stop()
  await service.dispose()
  await hubS3.stop()
  cdn.close()
})

test('a church without storage asks for some, and sees that it did', async () => {
  // Without the cloud there is no hub to watch it on: the card says so.
  await app.goto('/livestream')
  await app.getByTestId('player-hls').click()
  const card = app.getByTestId('hls-player')
  await expect(card.getByTestId('videos-cloud-off')).toBeVisible({
    timeout: 60_000,
  })
  const joined = await rig.api.post('/api/sync/cloud', {
    data: { serviceUrl: service.url },
  })
  expect(joined.ok(), await joined.text()).toBe(true)

  await app.reload()
  await expect(card.getByTestId('watch-add-storage')).toHaveAttribute(
    'href',
    '/settings/livestream/hls',
  )
  await card.getByTestId('watch-request-storage').click()
  await app.getByTestId('storage-request-contact').fill('ana@example.com')
  await app
    .getByTestId('storage-request-note')
    .fill('Două servicii pe duminică')
  await app.getByTestId('storage-request-send').click()
  await expect(card.getByTestId('storage-request-sent')).toContainText(
    'ana@example.com',
  )
  await expect(card.getByTestId('watch-request-storage')).toHaveCount(0)
  await app.reload()
  await expect(card.getByTestId('storage-request-sent')).toBeVisible()
  // Its own storage stays open to it.
  await expect(card.getByTestId('watch-add-storage')).toBeVisible()
})

test('testing its own storage lets the watch page read it, with one rule', async () => {
  // A new bucket lets no website read its files.
  rig.s3.corsRules.set(BUCKET, '')
  const saved = await rig.api.put('/api/livestream/hls/config', {
    data: rig.hlsConfig(true),
  })
  expect(saved.ok(), await saved.text()).toBe(true)

  await app.goto('/settings/livestream/hls')
  for (const _ of ['a new bucket', 'the same one again']) {
    await app
      .getByRole('button', { name: /Test connection|Testează conexiunea/ })
      .click()
    await expect(app.getByTestId('hls-test-result')).toHaveAttribute(
      'data-watch-page',
      'ready',
    )
    expect(corsRules()).toBe(1)
    await app.reload()
  }
  expect(rig.s3.corsRules.get(BUCKET)).toContain(publicApp.url)
})

test('the secret page is made on the Videos page and opens by its link', async ({
  browser,
}) => {
  await app.goto('/livestream-videos')
  const card = app.getByTestId('secret-page-card')
  await card.getByTestId('secret-page-create').click()
  await expect(card.getByTestId('secret-page-url')).toContainText('/videos')
  secretUrl = (await card.getByTestId('secret-page-url').textContent()) ?? ''
  expect(new URL(secretUrl).origin).toBe(publicApp.url)
  // The secret goes to no server: it is in the fragment.
  expect(new URL(secretUrl).hash).toMatch(/^#t=[\w-]{32,}$/)
  expect(new URL(secretUrl).search).not.toContain('t=')

  secretPage = await visit(browser, secretUrl)
  await expect(secretPage.getByTestId('secret-page')).toContainText(
    /No videos yet|Încă niciun video|Niciun video/,
  )
  await secretPage.evaluate(() => {
    ;(window as { isStillOpen?: boolean }).isStillOpen = true
  })
})

test('a livestream gets a watch address, plays on it live and appears on the secret page by itself', async ({
  browser,
}) => {
  // Storage set up before there were watch pages: only another site is let in.
  const othersRule =
    '<CORSRule><AllowedOrigin>https://biserica.example</AllowedOrigin><AllowedMethod>GET</AllowedMethod></CORSRule>'
  rig.s3.corsRules.set(BUCKET, othersRule)
  // Whoever asks for that folder's files gets their list, as from MinIO's
  // "public folder": one video would lead to all the others.
  rig.s3.listsPublicly = PREFIX

  await app.goto('/livestream')
  const { folder, started } = await rig.startStream()
  producer = startPlayableHls(rig.hlsDir(folder))
  await started
  await rig.presentVerse(VERSE)

  const live = app.getByTestId('hls-live-status')
  // Held off the hub, saying why, until the listing is off.
  await expect(live.getByTestId('watch-listed-storage')).toBeVisible({
    timeout: 60_000,
  })
  await expect(live.getByTestId('share-message')).toHaveCount(0)
  await expect(secretPage.getByTestId('live-badge')).toHaveCount(0)
  rig.s3.listsPublicly = null
  const message = live.getByTestId('share-message')
  await expect(message).toContainText('/live/', {
    timeout: 60_000,
  })
  await expect(live.getByTestId('watch-listed-storage')).toHaveCount(0)
  const shared = await message.innerText()
  watchUrl = shared.match(/https?:\/\/\S+\/live\/\S+/)?.[0] ?? ''
  await live.getByTestId('share-message-copy').click()
  await expect.poll(() => copied(app)).toBe(shared)
  await live.getByTestId('hls-url-copy').click()
  await expect.poll(() => copied(app)).toMatch(/\.m3u8$/)

  // Pushed to the open secret page: the same page, never reloaded.
  const onSecretPage = secretPage.getByTestId(`video-${videoIdOf(watchUrl)}`)
  await expect(onSecretPage).toBeVisible()
  await expect(onSecretPage.getByTestId('live-badge')).toBeVisible()
  expect(
    await secretPage.evaluate(
      () => (window as { isStillOpen?: boolean }).isStillOpen,
    ),
  ).toBe(true)

  const watch = await openPage(browser)
  const refused = refusals(watch)
  await watch.goto(watchUrl)
  await expect(watch.getByTestId('video-title')).toContainText('Serviciu divin')
  await expect(watch.getByTestId('live-badge').first()).toBeVisible()
  await play(watch)
  await expectPlaying(watch)
  await expect(watch.getByTestId('player-captions-text')).toContainText(VERSE, {
    timeout: 60_000,
  })
  expect(refused.filter((text) => /Content Security|CORS/.test(text))).toEqual(
    [],
  )

  // A mistyped public address saved meanwhile leaves them where they watch;
  // one that opens takes the video along.
  const { right, other } = publicAddresses()
  const { hlsUrl: playing } = await published()
  await savePublicAddress(`${rig.s3.endpoint}/gresit`)
  // The hub would have heard of it by then.
  await watch.waitForTimeout(6_000)
  expect((await published()).hlsUrl).toBe(playing)
  await expectPlaying(watch)
  const moved = playing.replace(right, other)
  const atOther = watch.waitForResponse((answer) =>
    answer.url().startsWith(other),
  )
  await savePublicAddress(other)
  await expect.poll(async () => (await published()).hlsUrl).toBe(moved)
  // It goes on there by itself: nobody has to press play again.
  await atOther
  await expect(watch.getByTestId('video-player')).toHaveAttribute(
    'data-playing',
    'true',
  )
  await expectPlaying(watch)
  await savePublicAddress(right)
  await expect.poll(async () => (await published()).hlsUrl).toBe(playing)

  // The livestream let the watch page in, beside the site already there.
  expect(rig.s3.corsRules.get(BUCKET)).toContain(othersRule)
  expect(corsRules()).toBe(2)

  // Ends: the badge goes on both pages, by itself.
  await rig.stopStream()
  await producer.stop()
  await rig.uploadDone()
  await expect(watch.getByTestId('live-badge')).toHaveCount(0)
  await expect(onSecretPage.getByTestId('live-badge')).toHaveCount(0)
})

test('the recording plays from its start, on a phone too', async ({
  browser,
}) => {
  const phone = await openPage(browser, {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const poster = phone.waitForResponse(/\/poster-\d+\.jpg$/)
  const playlist = phone.waitForResponse(/\/index\.m3u8$/)
  const segments: string[] = []
  phone.on('request', (request) => {
    if (request.url().endsWith('.ts')) segments.push(request.url())
  })
  await phone.goto(watchUrl)
  await expect(phone.getByTestId('player-start')).toBeVisible()
  // Its picture and playlist are read; none of its video before a press.
  expect((await poster).ok()).toBe(true)
  expect((await playlist).ok()).toBe(true)
  await rig.s3.settled(2_000)
  expect(segments).toEqual([])
  await play(phone)
  await expectPlaying(phone)
  expect((await videoState(phone)).time).toBeLessThan(15)

  // The controls go while it plays. A tap brings them back, and a finger
  // that rests on the seek bar keeps them; let go, the video goes there:
  // back to its start, where playing on never takes it.
  const seekBar = phone.getByTestId('player-seek')
  await expect(seekBar).toHaveCount(0)
  await phone.getByTestId('video-player').tap({ position: { x: 60, y: 40 } })
  await expect(phone.getByTestId('video-player')).toHaveAttribute(
    'data-playing',
    'true',
  )
  await expect(seekBar).toBeVisible({ timeout: CONTROLS_HIDE_MS })
  const bar = await boxOf(seekBar)
  const y = bar.y + bar.height / 2
  const { time: before } = await videoState(phone)
  const finger = await dragFinger(
    phone,
    { x: bar.x + bar.width * 0.6, y },
    { x: bar.x + 2, y },
  )
  // Held past the time the controls take to hide: they stay, and nothing seeks yet.
  await phone.waitForTimeout(CONTROLS_HIDE_MS + 500)
  await expect(seekBar).toHaveValue('0')
  expect((await videoState(phone)).time).toBeGreaterThan(before)
  await finger.lift()
  await expect
    .poll(async () => (await videoState(phone)).time)
    .toBeLessThan(before)
  await expect(seekBar).toHaveValue('0', { timeout: CONTROLS_HIDE_MS })
  await expect(seekBar).toHaveCount(0)

  const overflow = await phone.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  // Held sideways, the whole video, as large as the screen lets it be.
  await phone.setViewportSize({ width: 844, height: 390 })
  const box = await phone.getByTestId('video-player').boundingBox()
  expect(box?.height).toBeGreaterThan(300)
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(390)
})

test('another website shows the video with the copied code, and only the embed', async ({
  browser,
}) => {
  const watch = await visit(browser, watchUrl)
  await watch.getByTestId('video-embed').click()
  await watch.getByTestId('embed-copy').click()
  const code = await copied(watch)
  expect(code).toContain(`/embed/${videoIdOf(watchUrl)}`)

  let site: Server | undefined
  try {
    site = createServer((_, res) => {
      res
        .writeHead(200, { 'Content-Type': 'text/html' })
        .end(
          `<!doctype html><title>Site</title>${code}<iframe id="page" src="${watchUrl}"></iframe>`,
        )
    })
    await new Promise<void>((resolve) => site?.listen(0, '127.0.0.1', resolve))
    const { port } = site.address() as AddressInfo
    // Another site than the hub's: localhost, not 127.0.0.1.
    const page = await visit(browser, `http://localhost:${port}/`)
    const embed = page.frameLocator('iframe:not(#page)')
    await play(embed)
    await expectPlaying(embed)

    // Dragged back to its start with a mouse, from the bar's second step (3 s)
    // and held until its third (8 s): the browser then reports the slider
    // once more after the drag. The video still goes to its start, and
    // pausing leaves it there.
    const player = embed.getByTestId('video-player')
    const seekBar = embed.getByTestId('player-seek')
    const playedTo = (seconds: number) =>
      expect
        .poll(async () => (await videoState(embed)).time, { intervals: [100] })
        .toBeGreaterThan(seconds)
    await playedTo(3)
    await player.hover({ position: { x: 60, y: 40 } })
    const bar = await boxOf(seekBar)
    const y = bar.y + bar.height / 2
    await page.mouse.move(bar.x + bar.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(bar.x + 2, y, { steps: 10 })
    await playedTo(8)
    await page.mouse.up()
    await embed.getByTestId('player-play').click()
    await expect(player).toHaveAttribute('data-playing', 'false')
    expect((await videoState(embed)).time).toBeLessThan(3)

    await expect(
      page.frameLocator('#page').getByTestId('watch-page'),
    ).toHaveCount(0)
    await expect(embed.getByTestId('video-player')).toHaveCount(1)
  } finally {
    site?.closeAllConnections()
    site?.close()
  }
})

test('a corrected public address of the bucket reaches the video’s page, once nobody can list it there', async ({
  browser,
}) => {
  const before = await published()
  const { right, other: corrected } = publicAddresses()
  const folder = before.hlsUrl.split('/').at(-2) as string

  const kept = async () =>
    JSON.parse(
      await readFile(join(rig.streamsDir, folder, 'video.json'), 'utf8'),
    )

  // One that opens nothing is tried, and moves nothing.
  const { pathname } = new URL(before.hlsUrl.replace(`/${BUCKET}/`, '/'))
  await savePublicAddress(rig.s3.endpoint)
  await expect
    .poll(() => rig.s3.requests.some((asked) => asked.endsWith(` ${pathname}`)))
    .toBe(true)
  expect(await published()).toEqual(before)
  expect((await kept()).video.hlsUrl).toBe(before.hlsUrl)

  // One that lists the bucket waits.
  rig.s3.listsPublicly = ''
  await savePublicAddress(corrected)
  await expect.poll(kept).toMatchObject({
    isPublished: false,
    video: { hlsUrl: before.hlsUrl.replace(right, corrected) },
  })
  expect(await published()).toEqual(before)

  rig.s3.listsPublicly = null
  await savePublicAddress(corrected)
  await expect.poll(published).toEqual({
    ...before,
    hlsUrl: before.hlsUrl.replace(right, corrected),
    posterUrl: before.posterUrl.replace(right, corrected),
  })
  const watch = await openPage(browser)
  const playlist = watch.waitForResponse(
    before.hlsUrl.replace(right, corrected),
  )
  await watch.goto(watchUrl)
  expect((await playlist).status()).toBe(200)
  await play(watch)
  await expectPlaying(watch)

  await savePublicAddress(right)
  await expect.poll(published).toEqual(before)
})

test('a video’s page gives away nothing else of the church', async ({
  browser,
}) => {
  const id = videoIdOf(watchUrl)
  const list = (await (await rig.api.get('/api/church-videos')).json()).data
  const token = new URL(secretUrl).hash.slice('#t='.length)
  const secrets = [
    token,
    'AKIAE2E',
    'e2e-hls-secret',
    'ana@example.com',
    'secretAccessKey',
  ]
  expect(list.videos.map((video: { id: string }) => video.id)).toEqual([id])

  const watch = await openPage(browser)
  const answers: Promise<string>[] = []
  watch.on('response', (response) => {
    if (response.url().startsWith(service.url)) {
      // A stream of events never ends: read what a poll gets instead.
      if (!/events/.test(response.url())) answers.push(response.text())
    }
  })
  await watch.goto(watchUrl)
  await expect(watch.getByTestId('video-title')).toBeVisible()
  answers.push(
    fetch(`${service.url}/videos/${id}`).then((answer) => answer.text()),
    watch.content(),
  )
  for (const text of await Promise.all(answers)) {
    for (const secret of secrets) expect(text).not.toContain(secret)
  }
  // Exactly these: a field added later is a decision, not an accident.
  const video = await (await fetch(`${service.url}/videos/${id}`)).json()
  expect(Object.keys(video).sort()).toEqual([
    'church',
    'endedAt',
    'hlsUrl',
    'id',
    'posterUrl',
    'startedAt',
    'title',
  ])
  // The church's list takes its secret, however it is asked for.
  for (const path of ['/video-page/videos', '/video-page/events']) {
    const refused = await fetch(`${service.url}${path}`)
    await refused.body?.cancel()
    expect(refused.status).toBe(401)
  }
  // The hub holds no video: not a segment, not a playlist.
  const stored = [...hubS3.objects.keys()]
  expect(stored.filter((path) => /\.(ts|m3u8|mp4|vtt)$/.test(path))).toEqual([])
  expect(
    [...rig.s3.objects.keys()].filter(
      (path) =>
        path.startsWith(`/${BUCKET}/${PREFIX}/`) && path.endsWith('.ts'),
    ).length,
  ).toBeGreaterThan(0)
})

test('a long list opens with its newest videos; the older ones come when asked for', async () => {
  const older = await publishOlder(61)
  await app.goto('/livestream-videos')
  for (const page of [secretPage, app]) {
    // The livestream's own video is the newest; the page left open got it first.
    await page.reload()
    await expect(page.getByTestId(`video-${videoIdOf(watchUrl)}`)).toBeVisible()
    const oldest = page.getByTestId(`video-${older.at(-1)}`)
    await expect(oldest).toHaveCount(0)
    await page.getByTestId('videos-older').click()
    await expect(oldest).toBeVisible()
    await expect(page.getByTestId('videos-older')).toHaveCount(0)
    for (const id of older)
      await expect(page.getByTestId(`video-${id}`)).toHaveCount(1)
  }
})

test('a replaced link closes the page it opened, and so does turning it off', async ({
  browser,
}) => {
  await app.goto('/livestream-videos')
  const card = app.getByTestId('secret-page-card')
  await card.getByTestId('secret-page-replace').click()
  await app
    .getByTestId('secret-page-replace-confirm')
    .getByRole('button', { name: /Replace|Înlocuiește/ })
    .click()
  await expect(card.getByTestId('secret-page-url')).not.toHaveText(secretUrl)
  const newUrl = (await card.getByTestId('secret-page-url').textContent()) ?? ''

  // Closed where it was open, at once, and for whoever opens it now.
  await expect(secretPage.getByTestId('video-notice-linkGone')).toBeVisible()
  const late = await visit(browser, secretUrl)
  await expect(late.getByTestId('video-notice-linkGone')).toBeVisible()
  const onNewLink = await visit(browser, newUrl)
  await expect(
    onNewLink.getByTestId(`video-${videoIdOf(watchUrl)}`),
  ).toBeVisible()

  await card.getByTestId('secret-page-turn-off').click()
  await app
    .getByTestId('secret-page-turn-off-confirm')
    .getByRole('button', { name: /Turn off|Oprește|Dezactivează/ })
    .click()
  await expect(card.getByTestId('secret-page-create')).toBeVisible()
  await expect(onNewLink.getByTestId('video-notice-linkGone')).toBeVisible()
})

test('a removed video is gone from its page and its embeds; its files stay the church’s', async ({
  browser,
}) => {
  const id = videoIdOf(watchUrl)
  const watch = await visit(browser, watchUrl)
  await expect(watch.getByTestId('video-title')).toBeVisible()
  const files = rig.s3.objects.size

  await app.goto('/livestream-videos')
  const video = app.getByTestId(`video-${id}`)
  await video.getByTestId('video-more').click()
  await app.getByTestId('video-remove').click()
  await app
    .getByTestId('video-remove-confirm')
    .getByRole('button', { name: /Remove|Scoate|Șterge|Elimină/ })
    .click()
  await expect(video).toHaveCount(0)

  await expect(watch.getByTestId('video-notice-videoGone')).toBeVisible()
  const embed = await visit(browser, watchUrl.replace('/live/', '/embed/'))
  await expect(embed.getByTestId('embed-gone')).toBeVisible()
  expect(rig.s3.objects.size).toBe(files)
})
