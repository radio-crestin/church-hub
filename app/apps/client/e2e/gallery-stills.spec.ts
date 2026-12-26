import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

import {
  type BackgroundMedia,
  deleteUploadedMedia,
  JPEG_FIXTURE,
  label,
  MEDIA_API,
  uploadMedia,
  WEBM_FIXTURE,
} from './helpers/background-media'
import { largePhoto, largeVideo } from './helpers/large-media'

/**
 * The gallery's thumbnails are small stills the church PC draws once and
 * keeps (T-399), so the page never loads the files themselves, a broken one
 * holds up no other, and the page says when it is loading and why it can't.
 */

/** A WebM's first bytes, then nothing a player can read. */
const BROKEN_VIDEO = Buffer.concat([
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
  Buffer.alloc(4096, 7),
])

const card = (page: Page, media: BackgroundMedia) =>
  page.locator(`[data-testid="gallery-item"][data-media-id="${media.id}"]`)

test.afterEach(({ request }) => deleteUploadedMedia(request))

test('the page draws its thumbnails from small stills, never the files; a broken one says so and the others still show', async ({
  page,
  request,
}) => {
  const good = [
    await uploadMedia(request, largeVideo(20), 'video/webm', 'large.webm'),
    await uploadMedia(request, largePhoto(20), 'image/jpeg', 'large.jpg'),
  ]
  const broken: BackgroundMedia[] = []
  for (let i = 0; i < 4; i++) {
    const name = `broken-${i}.webm`
    broken.push(await uploadMedia(request, BROKEN_VIDEO, 'video/webm', name))
  }
  const files: string[] = []
  page.on('request', (sent) => {
    const { pathname } = new URL(sent.url())
    if (/\/api\/media\/backgrounds\/[^/]+$/.test(pathname)) files.push(pathname)
  })

  await page.goto('/gallery')
  for (const media of good) {
    await expect(
      card(page, media).getByTestId('background-media-still'),
    ).toHaveAttribute('data-ready', 'true', { timeout: 15_000 })
  }
  for (const media of broken) {
    await expect(
      card(page, media).getByTestId('media-unavailable'),
    ).toHaveAttribute('data-problem', 'broken')
  }
  expect(files).toEqual([])
})

test('a thumbnail once loaded stays one picture, however often the page is opened again', async ({
  page,
  request,
}) => {
  const media = await uploadMedia(
    request,
    largePhoto(20),
    'image/jpeg',
    'large.jpg',
  )
  await page.goto('/gallery')
  const still = card(page, media).getByTestId('background-media-still')
  await expect(still).toHaveAttribute('data-ready', 'true', { timeout: 15_000 })
  const picture = await still.evaluate(
    (image) => (image as HTMLImageElement).src,
  )

  await page.locator('aside a[href="/songs"]').first().click()
  await expect(still).toHaveCount(0)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('HeapProfiler.collectGarbage')

  // Were it let go of, each visit would decode and keep another copy of it.
  const isStillLoaded = await page.evaluate((src) => {
    const again = new Image()
    again.src = src
    return again.complete
  }, picture)
  expect(isStillLoaded).toBe(true)
})

test('the gallery says it is loading; when the church PC doesn’t answer it says so, and Try again brings the list', async ({
  page,
}) => {
  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route(`**${MEDIA_API}`, async (route) => {
    await held
    await route.abort()
  })
  await page.goto('/gallery')
  await expect(page.getByTestId('gallery-loading')).toHaveText(
    label('gallery', 'loading'),
  )
  answer()
  const failed = page.getByTestId('gallery-load-error')
  await expect(
    failed.getByText(label('gallery', 'errors.offline')),
  ).toBeVisible({ timeout: 15_000 })
  await page.unroute(`**${MEDIA_API}`)
  await failed.getByRole('button').click()
  await expect(page.getByTestId('gallery-item').first()).toBeVisible()
})

test('GET …/{id}/still: a small WebP, kept for good and gone with its file; 422 for a broken file, 404 and 400 for none', async ({
  request,
}) => {
  const files = [
    [readFileSync(WEBM_FIXTURE), 'video/webm'],
    [readFileSync(JPEG_FIXTURE), 'image/jpeg'],
  ] as const
  for (const [bytes, type] of files) {
    const media = await uploadMedia(request, bytes, type, 'still')
    const still = await request.get(`${media.url}/still`)
    expect(still.status()).toBe(200)
    expect(still.headers()['content-type']).toBe('image/webp')
    expect(still.headers()['cache-control']).toContain('immutable')
    expect((await still.body()).subarray(8, 12).toString()).toBe('WEBP')

    await request.delete(media.url)
    expect((await request.get(`${media.url}/still`)).status()).toBe(404)
  }
  const broken = await uploadMedia(request, BROKEN_VIDEO, 'video/webm', 'bad')
  const refused = await request.get(`${broken.url}/still`)
  expect(refused.status()).toBe(422)
  expect((await refused.json()).code).toBe('media_unreadable')
  expect((await request.get(`${MEDIA_API}/nothing.webm/still`)).status()).toBe(
    400,
  )
})
