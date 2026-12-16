import fs from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

import {
  backgroundImageStyle,
  deleteUploadedMedia,
  listMediaIds,
  MEDIA_API,
  PNG,
  setScreenSongBackground,
  uploadMedia,
  WEBM_FIXTURE,
} from './helpers/background-media'

/**
 * Screen backgrounds can be an uploaded image or video: the server stores and
 * serves the file (with Range support), the screen editor uploads / picks /
 * deletes it, and the projection draws it in a layer BELOW the lyrics — a
 * video keeps playing (same element) while the slides change.
 */

const ROOT = '[data-testid="screen-renderer-root"]'
const SONG_KEY = 'Do Major'

/** A line of lyrics on the projection (not its hidden measuring copy). */
function lyric(page: Page, text: string) {
  return page
    .locator(ROOT)
    .getByText(text, { exact: true })
    .and(page.locator(':not([aria-hidden="true"])'))
}

/** Frames the <video> has presented so far — grows across loops. */
function presentedFrames(page: Page): Promise<number> {
  return page
    .locator(`${ROOT} [data-testid="screen-background-video"]`)
    .evaluate(
      (el) =>
        (el as HTMLVideoElement).getVideoPlaybackQuality().totalVideoFrames,
    )
}

/**
 * DOM mutations inside the projection's background layer over `ms` — none
 * while nothing changes: the renderer re-renders every second (clock tick,
 * socket traffic), and any of that reaching the layer would restart a GIF or
 * reload the video.
 */
function backgroundLayerMutations(page: Page, ms: number): Promise<number> {
  return page.locator(`${ROOT} [data-testid="screen-background"]`).evaluate(
    (layer, duration) =>
      new Promise<number>((resolve) => {
        let count = 0
        const observer = new MutationObserver((records) => {
          count += records.length
        })
        observer.observe(layer, {
          subtree: true,
          childList: true,
          attributes: true,
        })
        setTimeout(() => {
          observer.disconnect()
          resolve(count)
        }, duration)
      }),
    ms,
  )
}

test.describe('Screen background media', () => {
  let screenId: number
  let songId: number
  const suffix = Date.now()
  const lyrics = [
    `Background verse one ${suffix}`,
    `Background verse two ${suffix}`,
    `Background verse three ${suffix}`,
  ]

  test.beforeAll(async ({ request }) => {
    const screenRes = await request.post('/api/screens', {
      data: { name: `E2E Background Media ${suffix}`, type: 'primary' },
    })
    expect([200, 201]).toContain(screenRes.status())
    screenId = (await screenRes.json()).data.id

    // The key makes slide 1 use "Song (first slide)" and slide 2 plain "Song",
    // so moving between them also switches the content config.
    const songRes = await request.post('/api/songs', {
      data: {
        title: `E2E Background Media ${suffix}`,
        keyLine: SONG_KEY,
        slides: lyrics.map((content, sortOrder) => ({ content, sortOrder })),
      },
    })
    expect(songRes.status()).toBe(201)
    songId = (await songRes.json()).data.id
  })

  // Each test's uploads go with it, so its videos never reach other specs.
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/stop')
    await deleteUploadedMedia(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop')
    if (screenId) await request.delete(`/api/screens/${screenId}`)
    if (songId) await request.delete(`/api/songs/${songId}`)
  })

  test('API stores, lists, serves (with ranges) and deletes an upload', async ({
    request,
    baseURL,
  }) => {
    const media = await uploadMedia(request, PNG, 'image/png', 'e2e bg.png')

    expect(media.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/,
    )
    expect(media).toMatchObject({
      kind: 'image',
      mimeType: 'image/png',
      size: PNG.length,
      url: `${MEDIA_API}/${media.id}`,
    })
    expect(typeof media.createdAt).toBe('number')

    // Newest first.
    expect((await listMediaIds(request))[0]).toBe(media.id)

    const full = await request.get(media.url)
    expect(full.status()).toBe(200)
    expect(full.headers()['content-type']).toBe('image/png')
    expect(full.headers()['accept-ranges']).toBe('bytes')
    expect(Buffer.compare(await full.body(), PNG)).toBe(0)

    const head = await request.head(media.url)
    expect(head.status()).toBe(200)
    expect(head.headers()['content-length']).toBe(String(PNG.length))

    const partial = await request.get(media.url, {
      headers: { Range: 'bytes=0-9' },
    })
    expect(partial.status()).toBe(206)
    expect(partial.headers()['content-range']).toBe(`bytes 0-9/${PNG.length}`)
    const partialBody = await partial.body()
    expect(partialBody.length).toBe(10)
    expect(Buffer.compare(partialBody, PNG.subarray(0, 10))).toBe(0)

    const unsatisfiable = await request.get(media.url, {
      headers: { Range: `bytes=${PNG.length + 10}-` },
    })
    expect(unsatisfiable.status()).toBe(416)
    expect(unsatisfiable.headers()['content-range']).toBe(
      `bytes */${PNG.length}`,
    )

    // A text file, sent as the app's page sends it (with its origin).
    const unsupported = await request.post(`${MEDIA_API}?name=notes.txt`, {
      headers: { 'Content-Type': 'text/plain', Origin: baseURL as string },
      data: Buffer.from('not an image'),
    })
    expect(unsupported.status()).toBe(415)

    // Ids are validated before touching the disk: no traversal, no guessing.
    for (const badId of ['..%2F..%2Fapp.db', '..%2Fapp.db', 'not-a-uuid.png']) {
      const res = await request.get(`${MEDIA_API}/${badId}`)
      expect([400, 404]).toContain(res.status())
      expect((await res.body()).toString('latin1')).not.toContain(
        'SQLite format',
      )
    }
    expect(
      (
        await request.get(
          `${MEDIA_API}/00000000-0000-4000-8000-000000000000.png`,
        )
      ).status(),
    ).toBe(404)

    const deleted = await request.delete(media.url)
    expect(deleted.status()).toBe(200)
    expect((await deleted.json()).data).toEqual({ success: true })

    expect((await request.get(media.url)).status()).toBe(404)
    expect(await listMediaIds(request)).not.toContain(media.id)
  })

  test('the projection draws an image background under the lyrics', async ({
    page,
    request,
  }) => {
    const media = await uploadMedia(request, PNG, 'image/png', 'display.png')
    await setScreenSongBackground(request, screenId, {
      type: 'image',
      imageUrl: media.url,
      color: '#000000',
      opacity: 0.5,
    })

    const present = await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    expect(present.ok()).toBeTruthy()

    await page.goto(`/screen/${screenId}`)
    const root = page.locator(ROOT)
    const background = root.getByTestId('screen-background')
    await expect(background).toHaveAttribute('data-background-type', 'image')
    const image = background.getByTestId('screen-background-image')
    await expect(image).toHaveAttribute(
      'style',
      backgroundImageStyle(media.url),
    )
    await expect(image).toHaveCSS('opacity', '0.5')

    const verse = lyric(page, lyrics[0])
    await expect(verse).toBeVisible({ timeout: 10000 })
    // The boot overlay fades out over the page before it is removed.
    await expect(page.locator('#loading-screen')).toHaveCount(0)

    // Opacity dims the background only — never the lyrics above it.
    await expect(root).toHaveCSS('opacity', '1')

    // Paint order: with hit-testing turned on for every element (the
    // background layer is pointer-events: none), the topmost element at the
    // centre of the lyrics must be the lyrics, not the background.
    await page.addStyleTag({
      content: `${ROOT}, ${ROOT} * { pointer-events: auto !important; }`,
    })
    const box = await verse.boundingBox()
    expect(box).not.toBeNull()
    const hit = await verse.evaluate(
      (text, point) => {
        const topmost = document.elementFromPoint(point.x, point.y)
        return {
          inBackground: !!topmost?.closest('[data-testid="screen-background"]'),
          onText:
            !!topmost && (text.contains(topmost) || topmost.contains(text)),
        }
      },
      {
        x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
        y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
      },
    )
    expect(hit).toEqual({ inBackground: false, onText: true })
  })

  test('a video background plays and keeps playing across slides', async ({
    page,
    request,
  }) => {
    const media = await uploadMedia(
      request,
      fs.readFileSync(WEBM_FIXTURE),
      'video/webm',
      'background-loop.webm',
    )
    expect(media.kind).toBe('video')
    await setScreenSongBackground(request, screenId, {
      type: 'video',
      videoUrl: media.url,
      color: '#000000',
      opacity: 1,
    })

    const present = await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    expect(present.ok()).toBeTruthy()

    await page.goto(`/screen/${screenId}`)
    const root = page.locator(ROOT)
    await expect(lyric(page, lyrics[0])).toBeVisible({
      timeout: 10000,
    })
    // The key is only drawn by the "Song (first slide)" layout.
    await expect(lyric(page, SONG_KEY)).toBeVisible()
    await expect(root.getByTestId('screen-background')).toHaveAttribute(
      'data-background-type',
      'video',
    )
    const video = root.getByTestId('screen-background-video')
    await expect(video).toHaveCount(1)

    const props = await video.evaluate((el) => {
      const v = el as HTMLVideoElement
      return {
        loop: v.loop,
        muted: v.muted,
        autoplay: v.autoplay,
        src: v.src,
      }
    })
    expect(props).toEqual({
      loop: true,
      muted: true,
      autoplay: true,
      src: new URL(media.url, page.url()).href,
    })

    // It really decodes and plays.
    await expect
      .poll(() => video.evaluate((el) => (el as HTMLVideoElement).readyState), {
        timeout: 10000,
      })
      .toBeGreaterThanOrEqual(2)
    const framesBefore = await presentedFrames(page)
    await expect
      .poll(() => presentedFrames(page), { timeout: 10000 })
      .toBeGreaterThan(framesBefore + 5)

    // Left alone for a few clock ticks, nothing touches the playing video.
    expect(await backgroundLayerMutations(page, 2500)).toBe(0)

    // Tag the element, change slide (first-slide layout → song layout, both
    // with the same video) and check the very same element is still playing.
    await video.evaluate((el) => {
      ;(window as unknown as { __e2eBgVideo: Element }).__e2eBgVideo = el
    })
    const next = await request.post('/api/presentation/navigate-temporary', {
      data: { direction: 'next', requestTimestamp: Date.now() },
    })
    expect(next.ok()).toBeTruthy()
    expect(
      (await next.json()).data.temporaryContent.data.currentSlideIndex,
    ).toBe(1)
    await expect(lyric(page, lyrics[1])).toBeVisible({
      timeout: 10000,
    })
    await expect(lyric(page, lyrics[0])).toHaveCount(0)
    await expect(lyric(page, SONG_KEY)).toHaveCount(0)

    const framesAfterNavigation = await presentedFrames(page)
    await expect
      .poll(() => presentedFrames(page), { timeout: 10000 })
      .toBeGreaterThan(framesAfterNavigation + 5)
    const state = await video.evaluate((el) => ({
      sameElement:
        el === (window as unknown as { __e2eBgVideo: Element }).__e2eBgVideo,
      paused: (el as HTMLVideoElement).paused,
    }))
    expect(state).toEqual({ sameElement: true, paused: false })
  })
})
