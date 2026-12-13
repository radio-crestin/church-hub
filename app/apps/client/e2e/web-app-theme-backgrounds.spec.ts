import {
  type APIRequestContext,
  devices,
  expect,
  type Locator,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  WEB_APP_API,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * The built-in themes' photos and videos on a phone running the web app with
 * the church PC off: the hub ships them (assets/theme-backgrounds/), and the
 * phone's own server reads them from there, so a screen whose theme uses
 * one shows it.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()

interface Template {
  id: number
  bundledKey: string | null
  layouts: Record<
    string,
    { background?: { imageUrl?: string; videoUrl?: string } }
  >
}

async function syncPcUntilIdle(api: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        return (await (await api.get('/api/sync/status')).json()).data
          .pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

/** The image the background layer shows, once it has loaded: its URL. */
async function loadedBackgroundImage(background: Locator): Promise<string> {
  const layer = background.getByTestId('screen-background-image')
  await expect(layer).toHaveCount(1, { timeout: 30_000 })
  const style = (await layer.getAttribute('style')) ?? ''
  const src = style.match(/url\("([^"]+)"\)/)?.[1] ?? ''
  const width = await layer.evaluate(async (_el, url) => {
    const image = new Image()
    image.src = url
    await image.decode()
    return image.naturalWidth
  }, src)
  expect(width).toBeGreaterThan(0)
  return src
}

test.describe
  .serial('Built-in theme backgrounds in the web app', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      try {
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('with the PC off, a screen whose theme uses a built-in photo shows it', async ({
      browser,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
      })
      const api = await pc.adminRequest()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const device = await api.post('/api/sync/cloud/devices', {
        data: {
          userId: users.find((user) => user.isSuperAdmin)?.id,
          name: 'E2E theme phone',
        },
      })
      const { joinUrl } = (await device.json()).data
      await syncPcUntilIdle(api)
      await api.dispose()
      await pc.stop()

      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      await waitForLibrary(page)

      const templates = (await pageApi(page, 'GET', '/api/slide-templates'))
        .json?.data as Template[]
      const sunrise = templates.find(
        (template) => template.bundledKey === 'photo_mountain_sunrise',
      ) as Template
      const ocean = templates.find(
        (template) => template.bundledKey === 'video_ocean_horizon',
      ) as Template
      const photoUrl = sunrise.layouts.song?.background?.imageUrl ?? ''
      const videoUrl = ocean.layouts.bible?.background?.videoUrl ?? ''
      expect(photoUrl).toContain('/api/media/theme-backgrounds/')

      // The phone's own server answers them: the photo whole, the video by
      // byte ranges (WebKit plays a video only from them).
      const answers = await page.evaluate(
        async ({ api, photoUrl, videoUrl }) => {
          const photo = await fetch(`${api}${photoUrl}`)
          const video = await fetch(`${api}${videoUrl}`, {
            headers: { Range: 'bytes=0-99' },
          })
          return {
            photo: {
              status: photo.status,
              type: photo.headers.get('content-type'),
              bytes: (await photo.arrayBuffer()).byteLength,
            },
            video: {
              status: video.status,
              type: video.headers.get('content-type'),
              bytes: (await video.arrayBuffer()).byteLength,
            },
          }
        },
        { api: WEB_APP_API, photoUrl, videoUrl },
      )
      expect(answers.photo).toMatchObject({ status: 200, type: 'image/jpeg' })
      expect(answers.photo.bytes).toBeGreaterThan(10_000)
      expect(answers.video).toEqual({
        status: 206,
        type: 'video/mp4',
        bytes: 100,
      })

      // A screen with that theme, shown in the live preview, draws the photo.
      const screen = await pageApi(page, 'POST', '/api/screens', {
        name: `E2E Sunrise ${Date.now()}`,
        type: 'primary',
        templateId: sunrise.id,
        isPreviewScreen: true,
      })
      expect(screen.status, JSON.stringify(screen.json)).toBeLessThan(300)
      const song = await pageApi(page, 'POST', '/api/songs', {
        title: `E2E Theme Song ${Date.now()}`,
        slides: [{ content: '<p>Glory to God</p>', sortOrder: 0 }],
      })
      const songId = (song.json?.data as { id: number }).id
      await page.goto(`${publicApp.url}/songs/${songId}`)
      await waitForApp(page)
      const presented = await pageApi(
        page,
        'POST',
        '/api/presentation/temporary-song',
        { songId, slideIndex: 0 },
      )
      expect(presented.status).toBe(200)
      const background = page
        .getByTestId('live-preview')
        .getByTestId('screen-background')
      await expect(background).toHaveAttribute('data-background-type', 'image')
      // The photo itself (the app hands the layer a blob of what it read):
      // the same size as the file the phone's server answers.
      const drawn = await loadedBackgroundImage(background)
      const sizes = await page.evaluate(
        async ({ api, photoUrl, drawn }) => {
          const image = new Image()
          image.src = drawn
          await image.decode()
          const file = await createImageBitmap(
            await (await fetch(`${api}${photoUrl}`)).blob(),
          )
          return {
            drawn: [image.naturalWidth, image.naturalHeight],
            file: [file.width, file.height],
          }
        },
        { api: WEB_APP_API, photoUrl, drawn },
      )
      expect(sizes.drawn).toEqual(sizes.file)
      await phone.close()
    })
  })
