import { expect, type Page, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import {
  findSong,
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * A guest's song library, past its first songs, goes in in memory and is
 * saved to the browser's storage in one write, as a church's first sync is
 * (a commit per slice on OPFS took half the time, more on a slower
 * machine). A song the guest saves while it goes in is kept with it: after
 * a reload the browser has both, and never downloads the library again.
 * What the guest writes meanwhile is on storage before it is answered: a
 * language saved then a reload, or a song saved then the tab closed, are
 * kept.
 */

const LATER_SONGS = '**/default-songs.later.ndjson*'
const publicApp = new PublicAppServer()

async function songTotal(page: Page): Promise<number> {
  const answer = await pageApi(page, 'GET', '/api/songs?limit=1')
  return (answer.json?.data as { total?: number } | undefined)?.total ?? 0
}

async function songsLoading(page: Page): Promise<boolean> {
  const answer = await pageApi(page, 'GET', '/api/sync/library-loading')
  return Boolean((answer.json?.data as { songs?: boolean } | null)?.songs)
}

/** Waits until the later songs go in (more than `above` songs), not all yet. */
async function untilGoingIn(page: Page, above: number): Promise<number> {
  let total = 0
  await expect
    .poll(
      async () => {
        total = await songTotal(page)
        return total > above && (await songsLoading(page))
      },
      { timeout: LIBRARY_TEST_TIMEOUT_MS, intervals: [100] },
    )
    .toBe(true)
  return total
}

async function language(page: Page): Promise<unknown> {
  const answer = await pageApi(
    page,
    'GET',
    '/api/settings/app_settings/language',
  )
  return (answer.json?.data as { value?: unknown } | undefined)?.value
}

test.describe
  .serial('A guest’s song library, written in memory', () => {
    test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('a song saved while the library goes in is kept with it', async ({
      browser,
    }) => {
      const guest = await browser.newContext()
      const page = await guest.newPage()
      let laterSongsAsked = 0
      await guest.route(LATER_SONGS, async (route) => {
        laterSongsAsked++
        await route.continue()
      })
      await page.goto(publicApp.url)
      await waitForApp(page)

      // The library still going in: a song saved now.
      expect(await songsLoading(page)).toBe(true)
      const title = `E2E Guest Saved Midway ${Date.now()}`
      const saved = await pageApi(page, 'POST', '/api/songs', {
        title,
        slides: [{ content: '<p>Saved while it went in</p>', sortOrder: 0 }],
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(201)
      await waitForLibrary(page)
      const total = await songTotal(page)
      expect(await findSong(page, title)).toBeTruthy()
      expect(laterSongsAsked).toBe(1)

      // Started again, the browser has both, from its storage.
      await page.reload()
      await waitForApp(page)
      expect(await songsLoading(page)).toBe(false)
      expect(await songTotal(page)).toBe(total)
      expect(await findSong(page, title)).toBeTruthy()
      expect(laterSongsAsked).toBe(1)
      await guest.close()
    })

    test('a language saved while it goes in survives a reload; a song, the tab closed', async ({
      browser,
    }) => {
      const guest = await browser.newContext()
      let page = await guest.newPage()
      await page.goto(publicApp.url)
      await waitForApp(page)

      // Saved while the later songs go in (in memory), then the page reloads
      // at once (as the language switch does).
      await untilGoingIn(page, await songTotal(page))
      const saved = await pageApi(page, 'POST', '/api/settings/app_settings', {
        key: 'language',
        value: 'ro',
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(200)
      const before = await untilGoingIn(page, 0)
      await page.reload()
      await waitForApp(page)
      expect(await language(page)).toBe('ro')

      // A song saved while they go in again, then the tab closed at once.
      await untilGoingIn(page, before)
      const title = `E2E Guest Saved Then Closed ${Date.now()}`
      const song = await pageApi(page, 'POST', '/api/songs', {
        title,
        slides: [
          { content: '<p>Saved, then the tab closed</p>', sortOrder: 0 },
        ],
      })
      expect(song.status, JSON.stringify(song.json)).toBe(201)
      await untilGoingIn(page, 0)
      await page.close()
      page = await guest.newPage()
      await page.goto(publicApp.url)
      await waitForApp(page)
      expect(await findSong(page, title)).toBeTruthy()
      expect(await language(page)).toBe('ro')
      await guest.close()
    })
  })
