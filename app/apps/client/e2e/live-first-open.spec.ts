import {
  type APIRequestContext,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { liveSnapshot } from './helpers/live-routes'
import { liveView } from './helpers/live-view'
import { mintDevice } from './helpers/mint-device'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'

/**
 * A phone opening the church while the PC presents (T-3044): it shows the
 * slide the church shows at once, whether it never opened the church
 * before (a new database) or last did over a service ago (its own slide
 * from then cleared as it starts). Neither has anything presented of its
 * own that could come after the church's.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()

/** Longer ago than a service (LIVE_STATE_MAX_AGE_MS, 3 h), with a margin. */
const OVER_A_SERVICE_MS = (3 * 60 + 10) * 60 * 1000

/** How soon a phone shows the church's slide once its app is up. */
const AT_ONCE_MS = 10_000

test.describe
  .serial('A phone opening the church while the PC presents', () => {
    test.setTimeout(240_000)

    const stamp = Date.now()
    const songTitle = `E2E First Open ${stamp}`
    const slides = ['First verse', 'Second verse', 'Third verse', 'Chorus']
    const links = { fresh: '', returning: '', reader: '' }
    const contexts: BrowserContext[] = []
    let pcApi: APIRequestContext
    let pcSongId = 0
    /** The phone last used over a service ago: its browser keeps it. */
    let returning: BrowserContext
    /** The address it was on, as its home screen keeps it. */
    let returningUrl = ''

    /** The PC presents `slide`; resolves once the backend has it. */
    async function pcPresents(request: APIRequestContext, slide: number) {
      const presented = await pcApi.post('/api/presentation/temporary-song', {
        data: { songId: pcSongId, slideIndex: slide },
      })
      expect(presented.ok()).toBe(true)
      await expect
        .poll(
          async () => {
            const { state } = await liveSnapshot(
              request,
              service.url,
              links.reader,
            )
            const content = state?.temporaryContent?.data as
              | { title?: string; currentSlideIndex?: number }
              | undefined
            return [content?.title, content?.currentSlideIndex]
          },
          { timeout: 60_000 },
        )
        .toEqual([songTitle, slide])
    }

    async function openPhone(context: BrowserContext, url: string) {
      const page: Page = await context.newPage()
      await page.goto(url)
      await waitForApp(page)
      return page
    }

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      test.setTimeout(120_000)
      try {
        for (const context of contexts) await context.close()
        await pcApi?.dispose()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC joins the cloud and mints the phones', async () => {
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_BACKEND_URL: service.url,
        CHURCH_HUB_SIGNALING_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
      })
      pcApi = await pc.adminRequest()
      const song = await pcApi.post('/api/songs', {
        data: {
          title: songTitle,
          slides: slides.map((text, sortOrder) => ({
            content: `<p>${text}</p>`,
            sortOrder,
          })),
        },
      })
      expect(song.ok()).toBe(true)
      pcSongId = (await song.json()).data.id
      expect(
        (
          await pcApi.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)
      const users = (await (await pcApi.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const admin = users.find((user) => user.isSuperAdmin)?.id as number
      links.fresh = await mintDevice(pcApi, admin, 'E2E phone, first open')
      links.returning = await mintDevice(pcApi, admin, 'E2E phone, returning')
      links.reader = await mintDevice(pcApi, admin, 'E2E live reader')
      await expect
        .poll(
          async () => {
            await pcApi.post('/api/sync/now')
            return (await (await pcApi.get('/api/sync/status')).json()).data
              .pendingCount
          },
          { timeout: 120_000, intervals: [500, 1000, 2000] },
        )
        .toBe(0)
    })

    test('over a service ago, a phone followed the church', async ({
      browser,
      request,
    }) => {
      // Its browser keeps what it showed. Its server runs that long ago:
      // its script comes from the app's server, not a service worker.
      returning = await browser.newContext({
        ...devices['Pixel 7'],
        serviceWorkers: 'block',
      })
      contexts.push(returning)
      publicApp.serverClockOffsetMs = -OVER_A_SERVICE_MS
      const page = await openPhone(returning, links.returning)
      await pcPresents(request, 1)
      await expect
        .poll(() => liveView(page), { timeout: 30_000 })
        .toEqual({ title: songTitle, slide: 1 })
      returningUrl = page.url()
      await page.close()
      publicApp.serverClockOffsetMs = 0
    })

    test('a phone opening the church for the first time shows the PC’s slide at once', async ({
      browser,
      request,
    }) => {
      await pcPresents(request, 2)
      const context = await browser.newContext({ ...devices['Pixel 7'] })
      contexts.push(context)
      const page = await openPhone(context, links.fresh)
      await expect
        .poll(() => liveView(page), { timeout: AT_ONCE_MS })
        .toEqual({ title: songTitle, slide: 2 })
    })

    test('a phone last used over a service ago shows the PC’s slide at once', async ({
      request,
    }) => {
      await pcPresents(request, 3)
      const page = await openPhone(returning, returningUrl)
      await expect
        .poll(() => liveView(page), { timeout: AT_ONCE_MS })
        .toEqual({ title: songTitle, slide: 3 })
    })
  })
