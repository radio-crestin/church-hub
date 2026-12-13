import {
  type BrowserContext,
  expect,
  type Frame,
  type Page,
  test,
} from '@playwright/test'

import { HUB_DEMO_SONGS } from './helpers/hub-demo-songs'
import { PublicAppServer } from './helpers/public-app'
import { pageApi, waitForApp } from './helpers/web-app'
import { DEMO_SONGS } from '../src/features/demo/demoSongs'

/**
 * The landing page's demo (features/demo, docs/landing-demo.md): `/demo` is
 * the whole web app as a guest on the Church Hub library, on a database in
 * memory, open on the landing's song with its first slide live; the landing
 * frames it, and `/demo/screen` beside it shows what it projects, on the
 * demo's own server. It keeps none of the web app's storage: a visitor's
 * church, session and settings stay as they were.
 */

const publicApp = new PublicAppServer()

const SONG = 'Cât de mare ești Isus'
const FIRST_SLIDE = 'Cât de mare ești Isus, cât ești Tu de frumos!'
const SECOND_SLIDE = 'Serafimii laude Îți cântă-n cor,'

/** What the web app keeps for a church it joined (churchBinding.ts). */
const JOINED_CHURCH = {
  'church-hub-church-bindings': JSON.stringify([
    {
      serviceUrl: 'https://sync.invalid',
      churchId: 'e2e-joined-church',
      token: 'e2e-device-token',
      readUrl: 'https://cdn.invalid/churches/e2e-joined-church',
      pcSignalId: null,
      relayUrl: 'https://sync.invalid',
      deviceId: 'e2e-device',
      userId: 'e2e-user',
    },
  ]),
  'church-hub-active-church': 'e2e-joined-church',
  'church-hub-theme': 'light',
  'church-hub-language': 'ro',
}

/** A page of the hub framing the demo and its screen, as the landing does. */
const LANDING_PATH = '/e2e-landing'
const LANDING_HTML = `<!doctype html><html><body style="margin:0">
<iframe id="demo" src="/demo?lang=en&theme=dark" width="1440" height="900"
  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"></iframe>
<iframe id="screen" src="/demo/screen" width="640" height="360"
  sandbox="allow-scripts allow-same-origin"></iframe>
</body></html>`

/** This browser's storage for the web app's origin: local storage, OPFS. */
async function webAppStorage(context: BrowserContext) {
  const page = await context.newPage()
  // A file of the app's, not its page: nothing starts there.
  await page.goto(`${publicApp.url}/site.webmanifest`)
  const stored = await page.evaluate(async () => {
    const opfs: string[] = []
    const root = await navigator.storage.getDirectory()
    for await (const name of (
      root as unknown as { keys(): AsyncIterable<string> }
    ).keys()) {
      opfs.push(name)
    }
    return { local: { ...localStorage }, opfs: opfs.sort() }
  })
  await page.close()
  return stored
}

function frameOf(page: Page, id: string): Frame {
  const frame = page.frame({ url: (url) => url.pathname === id })
  if (!frame) throw new Error(`no frame ${id}`)
  return frame
}

test.describe
  .serial('The landing page’s demo', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('/demo opens as a guest on the library, on the landing’s song, live', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      })
      const page = await context.newPage()
      const analytics: string[] = []
      page.on('request', (request) => {
        if (request.url().includes('posthog')) analytics.push(request.url())
      })

      const started = Date.now()
      const response = await page.goto(`${publicApp.url}/demo?lang=en`)
      await waitForApp(page)
      await expect(page.getByText(SONG).first()).toBeVisible({
        timeout: 30_000,
      })
      test.info().annotations.push({
        type: 'demo boot (cold)',
        description: `${Date.now() - started} ms`,
      })

      // The hub's own pages may frame it; the web app's other pages, nobody.
      expect(response?.headers()['content-security-policy']).toContain(
        "frame-ancestors 'self'",
      )
      const app = await context.request.get(`${publicApp.url}/`)
      expect(app.headers()['content-security-policy']).toContain(
        "frame-ancestors 'none'",
      )

      // A guest on the Church Hub library, in the address it was opened at.
      const me = await pageApi(page, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: 'Super Admin' })
      await expect(page).toHaveURL(/\/demo\?lang=en$/)
      // Its song's first slide on the screen.
      const state = await pageApi(page, 'GET', '/api/presentation/state')
      expect(JSON.stringify(state.json?.data)).toContain('ești Isus')

      // It installs nothing, and sends nothing to analytics.
      expect(
        await page.evaluate(
          async () => (await navigator.serviceWorker.getRegistrations()).length,
        ),
      ).toBe(0)
      expect(analytics).toEqual([])
      await context.close()
    })

    test('the hub publishes the demo’s songs where the phone app’s demo reads them', async ({
      request,
    }) => {
      const answer = await request.get(
        `${publicApp.url}${new URL(HUB_DEMO_SONGS).pathname}`,
      )
      expect(answer.status()).toBe(200)
      const songs = (await answer.json()) as { title: string }[]
      expect(songs.map((song) => song.title)).toEqual(DEMO_SONGS)
    })

    test('the demo keeps none of the web app’s storage: a joined church stays as it was', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        storageState: {
          cookies: [],
          origins: [
            {
              origin: publicApp.url,
              localStorage: Object.entries(JOINED_CHURCH).map(
                ([name, value]) => ({ name, value }),
              ),
            },
          ],
        },
      })
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/site.webmanifest`)
      await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory()
        await root.getFileHandle('e2e-church-marker', { create: true })
      })
      const before = await webAppStorage(context)

      await page.goto(`${publicApp.url}/demo?lang=en&theme=dark`)
      await waitForApp(page)
      // The demo sees no church, and keeps its own settings in memory.
      expect(
        await page.evaluate(() =>
          localStorage.getItem('church-hub-church-bindings'),
        ),
      ).toBeNull()
      await expect(page.getByText(SONG).first()).toBeVisible({
        timeout: 30_000,
      })
      expect(
        await page.evaluate(() => localStorage.getItem('church-hub-theme')),
      ).toBe('dark')
      // Its server holds no lock another tab of the web app would need.
      const locks = await page.evaluate(async () =>
        (await navigator.locks.query()).held?.map((lock) => lock.name),
      )
      expect(locks).not.toContain('church-hub-browser-server')
      await page.close()

      // The web app's own storage is untouched: its church, its settings,
      // and no database of the demo's beside its own.
      expect(await webAppStorage(context)).toEqual(before)
      expect(before.local['church-hub-church-bindings']).toBe(
        JOINED_CHURCH['church-hub-church-bindings'],
      )
      expect(before.opfs).toEqual(['e2e-church-marker'])
      await context.close()
    })

    test('with the web app installed, /demo still comes from the network, frameable', async ({
      browser,
    }) => {
      const context = await browser.newContext()
      const page = await context.newPage()
      // A page of the web app (a church's address) installs its service worker.
      await page.goto(`${publicApp.url}/e2e-no-such-church`)
      await page.waitForFunction(async () =>
        Boolean((await navigator.serviceWorker.ready).active),
      )
      await page.reload()
      expect(
        await page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
      ).toBe(true)

      // Its precached page forbids framing: the worker must not answer.
      const response = await page.goto(`${publicApp.url}/demo`)
      expect(response?.fromServiceWorker()).toBe(false)
      expect(response?.headers()['content-security-policy']).toContain(
        "frame-ancestors 'self'",
      )
      await waitForApp(page)
      await context.close()
    })

    test('framed by the hub, the screen beside the demo shows what it projects', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 2100, height: 950 },
      })
      const page = await context.newPage()
      await page.route(`${publicApp.url}${LANDING_PATH}`, (route) =>
        route.fulfill({ contentType: 'text/html', body: LANDING_HTML }),
      )
      // What the demo tells the landing (the message types it posts).
      await page.addInitScript(() => {
        const heard: string[] = []
        Object.assign(window, { heard })
        window.addEventListener('message', (event) => {
          if (typeof event.data?.type === 'string') heard.push(event.data.type)
        })
      })
      await page.goto(`${publicApp.url}${LANDING_PATH}`)
      const demo = frameOf(page, '/demo')
      await waitForApp(demo)
      await expect
        .poll(() =>
          page.evaluate(() => (window as unknown as { heard: string[] }).heard),
        )
        .toContain('church-hub-demo:ready')

      const screen = page.frameLocator('#screen')
      await expect(screen.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })

      // Next, in the demo: the screen follows.
      await demo
        .getByRole('button', { name: 'Next', exact: true })
        .first()
        .click()
      await expect(screen.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })

      // Reset (the demo reloaded): a fresh demo, and the screen on it.
      await demo.evaluate(() => window.location.reload())
      await waitForApp(frameOf(page, '/demo'))
      await expect(screen.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })
      await context.close()
    })
  })
