import { type Browser, expect, type Page, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { waitForApp } from './helpers/web-app'
import { DEMO_SONGS } from '../src/features/demo/demoSongs'

/**
 * Every demo opens on Songs (openDemoStartPage, features/demo): on a
 * laptop the song it set live, beside the list; on a phone the songs list,
 * under the Songs tab. Never on the app's start page (the control room,
 * or a kiosk's page) nor a page the app would reopen. Within a demo the
 * visitor stays where they went; a new start (a reload) opens on Songs
 * again. The phone app's demo: phone-start.spec.ts.
 */

const publicApp = new PublicAppServer()
const LIVE_SONG = DEMO_SONGS[0]
const LAPTOP = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

/** What the web app keeps in this browser: another page to reopen, a kiosk start page. */
const STORED_ELSEWHERE = {
  'church-hub-last-visited': JSON.stringify({
    songs: { songId: 999_999 },
    bible: { translationId: 1, bookId: 43, chapter: 3 },
  }),
  'church-hub-kiosk-settings': JSON.stringify({
    enabled: true,
    startupPage: { type: 'route', path: '/bible' },
  }),
}

async function openDemo(browser: Browser, viewport: typeof LAPTOP) {
  const context = await browser.newContext({
    viewport,
    storageState: {
      cookies: [],
      origins: [
        {
          origin: publicApp.url,
          localStorage: Object.entries(STORED_ELSEWHERE).map(
            ([name, value]) => ({ name, value }),
          ),
        },
      ],
    },
  })
  const page = await context.newPage()
  await page.goto(`${publicApp.url}/demo?lang=en`)
  await waitForApp(page)
  return { context, page }
}

/** The song page of the demo's live song: Songs, on a laptop. */
async function expectOnLiveSong(page: Page) {
  await expect(page.getByTestId('song-bookmark-toggle')).toBeVisible({
    timeout: 30_000,
  })
  await expect(page.getByText(LIVE_SONG).first()).toBeVisible()
}

test.describe
  .serial('The landing demo’s first page', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('on a laptop it opens on Songs, whatever the browser would reopen, and again after a reload', async ({
      browser,
    }) => {
      const { context, page } = await openDemo(browser, LAPTOP)
      await expectOnLiveSong(page)

      // Elsewhere within the demo, it stays there.
      await page.getByTestId('sidebar-link-bible').click()
      await expect(page.getByTestId('song-bookmark-toggle')).toBeHidden()
      await page.waitForTimeout(2000)
      await expect(page.getByTestId('song-bookmark-toggle')).toBeHidden()

      // A new start opens on Songs again.
      await page.reload()
      await waitForApp(page)
      await expectOnLiveSong(page)
      await context.close()
    })

    test('on a phone it opens on the Songs tab, whatever the browser would reopen', async ({
      browser,
    }) => {
      const { context, page } = await openDemo(browser, PHONE)
      // Its songs list, under the Songs tab, its song live.
      await expect(page.getByTestId('mobile-tab-songs')).toHaveAttribute(
        'aria-current',
        'page',
        { timeout: 30_000 },
      )
      await expect(
        page.getByText(LIVE_SONG).filter({ visible: true }).first(),
      ).toBeVisible()

      await page.getByTestId('mobile-tab-bible').click()
      await expect(page.getByTestId('mobile-tab-bible')).toHaveAttribute(
        'aria-current',
        'page',
      )
      await page.waitForTimeout(2000)
      await expect(page.getByTestId('mobile-tab-bible')).toHaveAttribute(
        'aria-current',
        'page',
      )
      await context.close()
    })
  })
