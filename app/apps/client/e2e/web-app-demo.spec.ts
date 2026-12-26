import { type BrowserContext, expect, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { waitForApp } from './helpers/web-app'
import { PLATFORMS } from '../../landing/src/release/pickDownloads'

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

    test('while no version is offered, its Install window gives the newest stable one, never one withdrawn', async ({
      browser,
    }) => {
      const context = await browser.newContext()
      const release = (version: string, prerelease: boolean) => ({
        tag: `v${version}`,
        prerelease,
        publishedAt: '2026-03-12T10:00:00Z',
        files: PLATFORMS.map((platform) => ({
          name: `church-hub-${platform}-v-${version}.any`,
          size: 60_000_000,
        })),
      })
      await context.route(
        'https://hub.radiocrestin.ro/cdn/releases/index.json',
        (route) =>
          route.fulfill({
            json: {
              latest: null,
              releases: [release('9.9.2', true), release('9.9.1', false)],
            },
          }),
      )
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/demo?lang=en`)
      await waitForApp(page)
      await page.getByTestId('install-app').click()
      await expect(page.getByTestId('install-native-download')).toHaveAttribute(
        'href',
        /^https:\/\/hub\.radiocrestin\.ro\/cdn\/releases\/v9\.9\.1\//,
      )
      await expect(page.getByTestId('install-native-meta')).toHaveText(
        /^Version 9\.9\.1 · 60 MB/,
      )
      await context.close()
    })
  })
