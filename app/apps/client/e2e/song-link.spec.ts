import { type APIRequestContext, devices, expect, test } from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { FakeS3 } from './helpers/fake-s3'
import { postHogRequests, scriptsLoaded } from './helpers/page-scripts'
import { PublicAppServer } from './helpers/public-app'
import {
  AppFileFetches,
  expectInstalledAfterContent,
  expectLoadedFilesKept,
} from './helpers/service-worker-install'
import { SyncService } from './helpers/sync-service'
import {
  LIBRARY_TEST_TIMEOUT_MS,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * A song shared by a link (T-177): "Share link" in the song's menu
 * publishes it through the sync service and hands out a page on the public
 * web app, with its words and chords for anyone; a device joined to the
 * church opens the song in the app instead. Stopping the link ends both.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** What a song's page may download of scripts, uncompressed. */
const SONG_PAGE_SCRIPTS_BYTES = 350_000

/** The link id in a song's page URL. */
const linkIdOf = (link: string) =>
  new URL(link).pathname.split('/').filter(Boolean).pop() ?? ''

/** Runs sync cycles until the PC has published everything it queued. */
async function publishAll(request: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        const status = (await (await request.get('/api/sync/status')).json())
          .data
        return status.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

test.describe
  .serial('Share a song by link', () => {
    test.setTimeout(180_000)

    const title = `E2E Linked ${Date.now()}`
    let songId = 0
    let link = ''
    let joinUrl = ''
    let phoneUserId = 0

    test.beforeAll(async ({ request }) => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()

      const created = await request.post('/api/songs', {
        data: {
          title,
          author: 'E2E Author',
          keyLine: 'G',
          slides: [
            {
              content: '<p>Glory to God</p><p>in the highest</p>',
              sortOrder: 0,
              label: 'V1',
              // On "Glory" and on "highest" (a line break takes a place).
              chords: [
                { wordIndex: 0, chord: 'G' },
                { wordIndex: 6, chord: 'D7' },
              ],
            },
            { content: '<p>Peace on earth</p>', sortOrder: 1, label: 'C' },
          ],
        },
      })
      expect(created.status()).toBe(201)
      songId = (await created.json()).data.id
    })

    test.afterAll(async ({ request }) => {
      try {
        if (songId) await request.delete(`/api/songs/${songId}`)
        if (phoneUserId) await request.delete(`/api/users/${phoneUserId}`)
        await request.delete('/api/sync/cloud')
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('with cloud sync off, a song has no link yet', async ({ request }) => {
      const refused = await request.post(`/api/song-links/${songId}`)
      expect(refused.status()).toBe(409)
      expect((await refused.json()).code).toBe('cloud_sync_off')
    })

    test('"Share link" gives a page anyone opens: words, chords over them, and the key', async ({
      page,
      request,
      browser,
    }) => {
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)

      await setAppLanguage(page, 'en')
      await page.goto(`/songs/${songId}`)
      await selectAction(page, 'song-actions-menu', 'song-share-link')
      const dialog = page.getByTestId('song-link-dialog')
      const url = dialog.getByTestId('song-link-url')
      await expect(url).toContainText(`${publicApp.url}/song/`)
      link = (await url.textContent()) ?? ''
      expect(link).toMatch(
        new RegExp(`^${publicApp.url}/song/[0-9a-f]{32}\\?s=`),
      )
      await dialog.getByRole('button', { name: 'Close' }).click()

      // The same song keeps its link: sharing it again updates the page.
      const again = await request.post(`/api/song-links/${songId}`)
      expect((await again.json()).data.url).toBe(link)

      // What the page reads names the song, not the church, and is never
      // cached, so stopping the link stops it at once.
      const churchId = (await connected.json()).data.churchId as string
      const published = await fetch(
        `${service.url}/sync/song-links/${linkIdOf(link)}`,
      )
      expect(published.headers.get('cache-control')).toBe('no-store')
      const body = await published.text()
      expect(body).not.toContain(churchId)
      expect(JSON.parse(body).churchMatch).toMatch(/^[0-9a-f]{64}$/)

      const visitor = await browser.newContext({ ...devices['Pixel 7'] })
      const visit = await visitor.newPage()
      await visit.goto(link)
      const song = visit.getByTestId('shared-song')
      await expect(song.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(song).toContainText('E2E Author · Key: G')
      const slides = song.getByTestId('shared-song-slide')
      await expect(slides).toHaveCount(2)
      await expect(slides.first()).toContainText('V1')
      await expect(slides.first()).toContainText('Glory')
      await expect(slides.nth(1)).toContainText('Peace on earth')
      const chords = song.getByTestId('shared-song-chord')
      await expect(chords.filter({ hasText: /^G$/ })).toHaveCount(1)
      await expect(chords.filter({ hasText: /^D7$/ })).toHaveCount(1)
      // Chords hide for those who only sing.
      await visit.getByTestId('shared-song-chords-toggle').click()
      await expect(chords).toHaveCount(0)
      // A visitor is no member: nothing of the app starts, nobody joins.
      expect(
        await visit.evaluate(() =>
          localStorage.getItem('church-hub-church-bindings'),
        ),
      ).toBeNull()
      await expect(visit.getByTestId('shared-song-open-in-app')).toHaveCount(0)
      await visitor.close()
    })

    test('a song’s link installs the web app only after the song shows, downloading nothing ahead of it', async ({
      browser,
    }) => {
      const visitor = await browser.newContext({ ...devices['Pixel 7'] })
      const fetches = new AppFileFetches(visitor)
      const visit = await visitor.newPage()
      await visit.goto(link)
      await expect(visit.getByTestId('shared-song')).toContainText(title)

      await expectInstalledAfterContent(visit)
      await expectLoadedFilesKept(visit)
      // No app, browser server, sqlite-wasm, fonts or exports: the shell.
      expect(fetches.aheadOfThePage()).toEqual([])
      await visitor.close()
    })

    test('a song’s link downloads its page alone: not the app, a church’s page, the sign-in or PostHog', async ({
      browser,
    }) => {
      const notNeeded = await Promise.all(
        [
          'router',
          'src/features/public-app/service/startWebApp.ts',
          'src/features/public-app/components/ChurchPage.tsx',
          'src/features/public-app/service/signInFromChurchPage.ts',
          // PostHog, by the one module that loads it, whatever its files are called
          'src/features/analytics/services/postHogModule.ts',
        ].map((chunk) => publicApp.chunkPath(chunk)),
      )
      const visitor = await browser.newContext({ ...devices['Pixel 7'] })
      const toPostHog = postHogRequests(visitor)
      const visit = await visitor.newPage()
      await visit.goto(link)
      await expect(visit.getByTestId('shared-song')).toContainText(title)

      const scripts = await scriptsLoaded(visit)
      expect(scripts.paths).toContain(
        await publicApp.chunkPath(
          'src/features/public-app/components/SharedSongPage.tsx',
        ),
      )
      expect(scripts.paths.filter((path) => notNeeded.includes(path))).toEqual(
        [],
      )
      // The entry and the page's own code (1.1 MB before the entry split).
      expect(scripts.bytes).toBeLessThan(SONG_PAGE_SCRIPTS_BYTES)
      expect(toPostHog).toEqual([])
      await visitor.close()
    })

    test('a device of the church sees the song at once, and can open it in the app', async ({
      browser,
      request,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      const phoneUser = await request.post('/api/users', {
        data: {
          name: `E2E Link phone ${Date.now()}`,
          permissions: ['songs.view'],
        },
      })
      phoneUserId = (await phoneUser.json()).data.user.id
      const device = await request.post('/api/sync/cloud/devices', {
        data: { userId: phoneUserId, name: 'E2E link phone' },
      })
      expect(device.status()).toBe(201)
      joinUrl = (await device.json()).data.joinUrl
      await publishAll(request)

      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      await page.goto(link)
      // The song shows straight from its shared copy: no app to start, no
      // library to sync first, so nothing to say it has not synced yet.
      await expect(page.getByTestId('shared-song')).toContainText(title, {
        timeout: 15_000,
      })
      // The app opens on it under the church's address (from its PC's name),
      // by the song's uuid, the same on every device.
      await page.getByTestId('shared-song-open-in-app').click()
      await expect(page).toHaveURL(
        new RegExp(
          `^${publicApp.url}/[a-z0-9]+(?:-[a-z0-9]+)+/songs/[0-9a-f-]{32,36}$`,
        ),
        { timeout: 60_000 },
      )
      // It shows once the phone's first sync has brought the song: minutes
      // on a CI runner.
      await waitForLibrary(page)
      await expect(page.getByText(title).first()).toBeVisible()
      await phone.close()
    })

    test('stopping the link: its page says the song is no longer shared', async ({
      page,
      browser,
      request,
    }) => {
      await setAppLanguage(page, 'en')
      await page.goto(`/songs/${songId}`)
      await selectAction(page, 'song-actions-menu', 'song-share-link')
      const dialog = page.getByTestId('song-link-dialog')
      await expect(dialog.getByTestId('song-link-url')).toHaveText(link)
      await dialog.getByTestId('song-link-stop').click()
      await expect(
        page.getByText('The link no longer opens this song.'),
      ).toBeVisible()

      const visitor = await browser.newContext()
      const visit = await visitor.newPage()
      await visit.goto(link)
      await expect(visit.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'song.notFound',
      )
      await visitor.close()

      // Sharing the song again makes a new link; the stopped one stays dead.
      const again = await request.post(`/api/song-links/${songId}`)
      const newLink = (await again.json()).data.url as string
      expect(newLink).not.toBe(link)
      const stopped = await fetch(
        `${service.url}/sync/song-links/${linkIdOf(link)}`,
      )
      expect(stopped.status).toBe(404)
      await request.delete(`/api/song-links/${songId}`)
    })
  })
