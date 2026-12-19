import { expect, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import {
  AppFileFetches,
  expectInstalledAfterContent,
  expectLoadedFilesKept,
  SHELL,
} from './helpers/service-worker-install'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * The web app's service worker (publicAppBuild.ts): it precaches only the
 * app's shell, installs once the page shows its content (so it never
 * competes with a first visit's downloads), and keeps the app's files a
 * page used, so a page opened once opens offline. A song's link:
 * song-link.spec.ts.
 */

const publicApp = new PublicAppServer()

test.describe
  .serial('The web app’s service worker', () => {
    test.beforeAll(async () => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('a guest’s first visit: the shell alone precached, installed after the app shows, and it opens offline', async ({
      browser,
      request,
    }) => {
      test.setTimeout(240_000)
      const guest = await browser.newContext()
      const fetches = new AppFileFetches(guest)
      const page = await guest.newPage()
      await page.goto(`${publicApp.url}/present`)
      await waitForApp(page)

      await expectInstalledAfterContent(page)
      await expectLoadedFilesKept(page)
      expect(fetches.aheadOfThePage()).toEqual([])

      await guest.setOffline(true)
      await page.reload()
      await waitForApp(page)
      const me = await pageApi(page, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: 'Super Admin' })
      await guest.close()
      await test.step('it precaches the app’s shell only', async () => {
        const sw = await (await request.get(`${publicApp.url}/sw.js`)).text()
        const precached = [...sw.matchAll(/\{url:"([^"]+)",revision:/g)].map(
          (match) => `/${match[1]}`,
        )
        expect(precached).toContain('/index.html')
        expect(precached.filter((url) => !SHELL.test(url))).toEqual([])
        expect(precached.filter((url) => url.endsWith('.js'))).toHaveLength(1)
      })
    })
  })
