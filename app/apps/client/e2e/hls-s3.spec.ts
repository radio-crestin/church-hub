import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'

import { startFakeHlsProducer } from './helpers/fake-hls-producer'
import { BUCKET, HlsRig, PREFIX } from './helpers/hls-stream'

/**
 * HLS & S3, set up on its settings page: a stream fills its own folder in
 * the bucket while it runs: the video (here from a fake producer standing in
 * for the stream engine's ffmpeg), the master playlist with a subtitles
 * rendition of the text on screen, and metadata/events.jsonl. The Live
 * Stream page shows the stream's HLS URL meanwhile. The bucket's secret key
 * stays on the server. A public address that doesn't open the bucket is
 * named, with the one that does, and correcting it corrects the last
 * stream's link; an address of the church's own (a CDN) is left alone.
 */

const PUBLIC_ADDRESS = /Public bucket address|Adresa publică a bucketului/
const VERSE = 'Fiindcă atât de mult a iubit Dumnezeu lumea'
const rig = new HlsRig()
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

interface VttCue {
  start: number
  end: number
  text: string
}

const seconds = (time: string) => {
  const [h, m, s] = time.split(':').map(Number)
  return h * 3600 + m * 60 + s
}

function parseVtt(vtt: string): VttCue[] {
  return [
    ...vtt.matchAll(
      /(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})\n([\s\S]*?)(?:\n\n|\n?$)/g,
    ),
  ].map(([, start, end, text]) => ({
    start: seconds(start),
    end: seconds(end),
    text,
  }))
}

test.describe.configure({ mode: 'serial' })
test.setTimeout(240_000)

test.beforeAll(async () => {
  test.setTimeout(300_000)
  await rig.start()
})

test.afterAll(async () => {
  await rig.dispose()
})

test('a stream fills its bucket folder: video, subtitles of what was shown, events', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: rig.server.baseURL,
    storageState: await rig.api.storageState(),
  })
  const page = await context.newPage()
  const { s3 } = rig

  // Settings › Live Stream › HLS & S3.
  await page.goto('/settings/livestream/hls')
  const storage = page.getByTestId('hls-settings-storage')
  await storage.getByTestId('hls-enabled').click()
  await storage.getByLabel(/S3 address|Adresă S3/).fill(s3.endpoint)
  await storage.getByLabel(/^(Bucket)$/).fill(BUCKET)
  await storage.getByLabel(/Folder in the bucket|Folder în bucket/).fill(PREFIX)
  await storage.getByLabel(/^(Access key|Cheie de acces)$/).fill('AKIAE2E')
  await storage.getByLabel(/^(Secret key|Cheie secretă)$/).fill('e2e-secret')
  // The public address fills itself in from the two: where the files go.
  await expect(storage.getByLabel(PUBLIC_ADDRESS)).toHaveValue(
    `${s3.endpoint}/${BUCKET}`,
  )
  await expect(page.getByTestId('hls-url-preview')).toHaveText(
    `${s3.endpoint}/${BUCKET}/${PREFIX}/2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654/index.m3u8`,
  )
  await storage
    .getByRole('button', { name: /Test connection|Testează conexiunea/ })
    .click()
  await expect(page.getByTestId('hls-test-result')).toHaveText(
    /Connection works|Conexiunea funcționează/,
  )
  await storage.getByRole('button', { name: /^(Save|Salvează)$/ }).click()
  await expect
    .poll(async () => {
      const res = await rig.api.get('/api/livestream/hls/config')
      return (await res.json()).data
    })
    .toMatchObject({ isEnabled: true, hasSecret: true, pathPrefix: PREFIX })

  // A stream, with the stream engine's HLS stood in for.
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder))
  await started
  const hlsUrl = `${s3.endpoint}/${BUCKET}/${PREFIX}/${folder}/index.m3u8`

  await page.goto('/livestream')
  await page.getByTestId('player-hls').click()
  await expect(page.getByTestId('hls-live-status')).toContainText(hlsUrl)

  const songAt = (Date.now() - producer.startedAt) / 1000
  const lyric = await rig.presentSong()
  // The song's time on screen: the captions' cues are checked against it.
  await sleep(4500)
  const verseAt = (Date.now() - producer.startedAt) / 1000
  await rig.presentVerse(VERSE)
  // The verse's time on screen.
  await sleep(4500)
  producer.stop()
  await rig.stopStream()
  await rig.uploadDone()
  await context.close()

  // The master playlist: the video, with the subtitles rendition.
  const master = rig.object(folder, 'index.m3u8') ?? ''
  expect(master).toContain(
    '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="Church Hub",LANGUAGE="ro",DEFAULT=YES,AUTOSELECT=YES,URI="subtitles/index.m3u8"',
  )
  expect(master).toMatch(/#EXT-X-STREAM-INF:BANDWIDTH=\d+,SUBTITLES="subs"\n/)
  expect(master).toContain('video/index.m3u8')
  // Its bandwidth is at least the peak the segments measure.
  const peak = Math.max(
    ...(
      rig.object(folder, 'video/index.m3u8')?.match(/segment_\d+\.ts/g) ?? []
    ).map(
      (name) =>
        ((s3.objects.get(`/${BUCKET}/${PREFIX}/${folder}/video/${name}`)
          ?.length ?? 0) *
          8) /
        2,
    ),
  )
  expect(Number(master.match(/BANDWIDTH=(\d+)/)?.[1])).toBeGreaterThanOrEqual(
    peak,
  )

  // The video playlist ended, every segment in the bucket.
  const video = rig.object(folder, 'video/index.m3u8') ?? ''
  expect(video).toContain('#EXT-X-ENDLIST')
  expect(video).toContain('#EXT-X-PROGRAM-DATE-TIME:')
  const segments = video.match(/segment_\d+\.ts/g) ?? []
  expect(segments).toHaveLength(producer.segments)
  for (const name of segments) {
    expect(rig.object(folder, `video/${name}`)).toBeDefined()
  }

  // The subtitles mirror it, a WebVTT segment for each video segment.
  const subtitles = rig.object(folder, 'subtitles/index.m3u8') ?? ''
  expect(subtitles).toContain('#EXT-X-ENDLIST')
  const vttNames = subtitles.match(/segment_\d+\.vtt/g) ?? []
  expect(vttNames).toEqual(segments.map((name) => name.replace('.ts', '.vtt')))
  expect(subtitles.match(/#EXTINF:[\d.]+,/g)).toEqual(
    video.match(/#EXTINF:[\d.]+,/g),
  )
  const vtts = vttNames.map((name) => rig.object(folder, `subtitles/${name}`))
  for (const vtt of vtts) {
    expect(vtt).toMatch(
      /^WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:126000,LOCAL:00:00:00\.000\n/,
    )
  }
  const cues = vtts.flatMap((vtt) => parseVtt(vtt ?? ''))
  const firstWith = (text: string) =>
    Math.min(
      ...cues.filter((cue) => cue.text.includes(text)).map((c) => c.start),
    )
  // Each shows up when it came on screen, on the video's timeline.
  expect(firstWith(lyric)).toBeGreaterThanOrEqual(songAt - 0.5)
  expect(firstWith(lyric)).toBeLessThanOrEqual(songAt + 1.5)
  expect(firstWith(VERSE)).toBeGreaterThanOrEqual(verseAt - 0.5)
  expect(firstWith(VERSE)).toBeLessThanOrEqual(verseAt + 1.5)
  expect(
    s3.contentType.get(
      `/${BUCKET}/${PREFIX}/${folder}/subtitles/${vttNames[0]}`,
    ),
  ).toBe('text/vtt; charset=utf-8')

  // Every event, each with the stream's YouTube and HLS URLs.
  const events = (rig.object(folder, 'metadata/events.jsonl') ?? '')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  const names = events.map((event) => event.event)
  expect(names[0]).toBe('stream.started')
  expect(names).toEqual(expect.arrayContaining(['song.shown', 'bible.shown']))
  expect(names.at(-1)).toBe('stream.stopped')
  for (const event of events) {
    expect(event.version).toBe(1)
    expect(event.stream).toMatchObject({
      folder,
      hlsUrl,
      youtubeUrl: expect.stringMatching(/youtu/),
    })
  }
  const verse = events.find((event) => event.event === 'bible.shown')
  expect(verse.content.text).toBe(VERSE)
  // Written at the start and the end, not every few seconds.
  const eventWrites = s3.writes.filter((write) =>
    write.path.endsWith(`/${folder}/metadata/events.jsonl`),
  )
  expect(eventWrites.length).toBeLessThanOrEqual(3)

  // Nothing uploaded holds a key: the bucket's, YouTube's tokens.
  for (const [path, body] of s3.objects) {
    for (const secret of ['e2e-secret', 'e2e-access', 'e2e-refresh']) {
      expect({ path, secret, found: body.includes(secret) }).toEqual({
        path,
        secret,
        found: false,
      })
    }
  }

  // The whole stream's subtitles, to attach to the YouTube video: its 0:00
  // is the stream's start on YouTube (stream.started), not the countdown's.
  const full = rig.object(folder, 'subtitles/full.vtt') ?? ''
  expect(full).toContain(VERSE)
  const occurred = (name: string) =>
    Date.parse(events.find((event) => event.event === name).occurredAt)
  const songCue = parseVtt(full).find((cue) => cue.text.includes(lyric))
  expect(songCue?.start).toBeCloseTo(
    (occurred('song.shown') - occurred('stream.started')) / 1000,
    2,
  )

  await test.step('the secret key never comes back, and goes to no new endpoint', async () => {
    const saved = await rig.api.put('/api/livestream/hls/config', {
      data: rig.hlsConfig(false),
    })
    expect(saved.ok(), await saved.text()).toBe(true)
    const config = (
      await (await rig.api.get('/api/livestream/hls/config')).json()
    ).data
    expect(config).toMatchObject({ hasSecret: true, isEnabled: false })
    expect(JSON.stringify(config)).not.toContain('e2e-hls-secret')

    // Kept when left empty, for the same endpoint.
    const kept = await rig.api.put('/api/livestream/hls/config', {
      data: { ...rig.hlsConfig(false), secretAccessKey: '' },
    })
    expect(kept.ok()).toBe(true)

    // A new endpoint without the secret again is refused, and so is its test.
    const elsewhere = {
      ...rig.hlsConfig(false),
      endpoint: 'http://127.0.0.1:9',
      secretAccessKey: '',
    }
    const moved = await rig.api.put('/api/livestream/hls/config', {
      data: elsewhere,
    })
    expect(moved.status()).toBe(400)
    expect((await moved.json()).error).toMatch(/endpoint/)
    const tried = await rig.api.post('/api/livestream/hls/test', {
      data: elsewhere,
    })
    expect(tried.status()).toBe(400)

    // The public URL goes into every event and playlist: no credentials in it.
    const withCredentials = await rig.api.put('/api/livestream/hls/config', {
      data: {
        ...rig.hlsConfig(false),
        publicBaseUrl: `http://user:e2e-hls-secret@127.0.0.1:9/${BUCKET}`,
      },
    })
    expect(withCredentials.status()).toBe(400)

    const keptTest = await rig.api.post('/api/livestream/hls/test', {
      data: { ...rig.hlsConfig(false), secretAccessKey: '' },
    })
    expect((await keptTest.json()).data).toEqual({
      success: true,
      // The bucket lets the hub's watch pages play from it (T-366).
      watchPage: 'ready',
      hubOrigin: 'https://hub.radiocrestin.ro',
    })
  })
})

test('a public address without the bucket is named and corrected, the last link with it', async ({
  browser,
}) => {
  const right = `${rig.s3.endpoint}/${BUCKET}`
  // A stream with what v0.1.119 let be saved: the S3 address alone.
  const saved = await rig.api.put('/api/livestream/hls/config', {
    data: { ...rig.hlsConfig(true), publicBaseUrl: rig.s3.endpoint },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder))
  await started
  await expect
    .poll(() => rig.object(folder, 'index.m3u8'), { timeout: 30_000 })
    .toBeTruthy()
  producer.stop()
  await rig.stopStream()
  await rig.uploadDone()
  const linkAt = (address: string) =>
    `${address}/${PREFIX}/${folder}/index.m3u8`
  expect((await fetch(linkAt(rig.s3.endpoint))).status).toBe(404)

  // A church's own site in front of the bucket, and one that answers every
  // address with its home page.
  const listen = async (answer: (path: string) => Promise<string | Buffer>) => {
    const server = createServer(async (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.end(await answer(new URL(req.url ?? '/', 'http://x').pathname))
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const { port } = server.address() as AddressInfo
    return { url: `http://127.0.0.1:${port}`, close: () => server.close() }
  }
  const cdn = await listen(
    async (path) => rig.s3.objects.get(`/${BUCKET}${path}`) ?? '',
  )
  const website = await listen(async () => '<h1>Biserica</h1>')

  const context = await browser.newContext({
    baseURL: rig.server.baseURL,
    storageState: await rig.api.storageState(),
  })
  try {
    const page = await context.newPage()
    await page.goto('/settings/livestream/hls')
    const storage = page.getByTestId('hls-settings-storage')
    const address = storage.getByLabel(PUBLIC_ADDRESS)
    const hint = page.getByTestId('public-address-hint')
    const result = page.getByTestId('hls-test-result')
    const lastStream = page.getByTestId('hls-settings-last-stream')
    const button = (name: RegExp) => storage.getByRole('button', { name })

    await test.step('the settings say it at once, and offer the right one', async () => {
      await expect(lastStream).toContainText(linkAt(rig.s3.endpoint))
      await expect(hint).toContainText(right)
      await button(/Use this address|Folosește această adresă/).click()
      await expect(address).toHaveValue(right)
      await expect(hint).toHaveCount(0)
    })

    await test.step('so does a save, which the right address then puts right', async () => {
      await address.fill(`${rig.s3.endpoint}/`)
      await storage
        .getByLabel(/Folder in the bucket|Folder în bucket/)
        .fill('altundeva')
      await button(/^(Save|Salvează)$/).click()
      await expect(result).toHaveAttribute('data-watch-page', 'wrong_address')
      await expect(result).toContainText(right)
      await button(/Save with this address|Salvează cu această adresă/).click()
      await expect(result).toHaveAttribute('data-watch-page', 'ready')
      await expect(address).toHaveValue(right)
      // In the folder it was uploaded to, not the one set since.
      await expect(lastStream).toContainText(linkAt(right))
      expect((await rig.status()).hlsUrl).toBe(linkAt(right))
      // What the page shows once Church Hub has restarted, as after an update.
      const config = await rig.api.get('/api/livestream/hls/config')
      expect((await config.json()).data.lastHlsUrl).toBe(linkAt(right))
      expect(await (await fetch(linkAt(right))).text()).toContain('#EXTM3U')
      // Nothing of the tests stays in the bucket.
      expect(
        [...rig.s3.objects.keys()].filter((path) => path.includes('-test-')),
      ).toEqual([])
    })

    await test.step('an address of one’s own works, and stays', async () => {
      await address.fill(cdn.url)
      await expect(hint).toHaveCount(0)
      await storage.getByLabel(/^(Bucket)$/).fill('altul')
      await storage.getByLabel(/^(Bucket)$/).fill(BUCKET)
      await expect(address).toHaveValue(cdn.url)
      await button(/^(Save|Salvează)$/).click()
      await expect(result).toHaveAttribute('data-watch-page', 'ready')
      await expect(lastStream).toContainText(linkAt(cdn.url))
      expect(await (await fetch(linkAt(cdn.url))).text()).toContain('#EXTM3U')
    })

    await test.step('a website that answers anything is not the bucket', async () => {
      await address.fill(website.url)
      await button(/Test connection|Testează conexiunea/).click()
      await expect(result).toHaveAttribute('data-watch-page', 'wrong_address')
      await expect(result).toContainText(right)
    })

    await test.step('Cloudflare R2’s S3 address is never the public one', async () => {
      await address.fill('')
      await storage
        .getByLabel(/S3 address|Adresă S3/)
        .fill('https://cont.r2.cloudflarestorage.com')
      await expect(address).toHaveValue('')
      await expect(hint).toContainText('Public Development URL')
    })
  } finally {
    await context.close()
    cdn.close()
    website.close()
  }
})
