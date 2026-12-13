import {
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { scriptsLoaded } from './helpers/page-scripts'
import { PublicAppServer } from './helpers/public-app'

/**
 * The web app offers the store app on a phone (features/app-banner): our
 * banner on Android, whose button opens the same page in the app by an
 * intent link; Safari's Smart App Banner on an iPhone, opening the page
 * it is on; nothing on a computer. The hub serves the files that let
 * iOS and Android open its links in the app (docs/app-links.md). The
 * functions behind them: app-banner.api.spec.ts.
 */

const publicApp = new PublicAppServer()

/** A song's link whose song is gone: its page shows at once, offline too. */
const SONG_PAGE = `/song/${'a'.repeat(32)}?from=e2e#v=1`
const BANNER_CODE = 'src/features/app-banner/mountAndroidAppBanner.tsx'
const UPLOAD_KEY =
  'AB:57:5B:CD:94:42:A9:1C:D0:4C:60:0C:F2:A8:87:E4:6B:25:76:51:2C:5A:16:04:52:AE:10:35:73:5C:0A:58'
const PLAY_SIGNING_KEY =
  '1E:84:82:FE:23:50:D9:4D:94:10:4F:01:72:1A:95:A7:5F:65:3D:90:59:99:E7:50:ED:EE:1F:0B:EF:C8:2E:71'
const PLAY_STORE_FALLBACK =
  'S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dro.radiocrestin.churchhub'
const intentTo = (page: string) =>
  `intent://hub.radiocrestin.ro${page}#Intent;scheme=churchhub;package=ro.radiocrestin.churchhub;${PLAY_STORE_FALLBACK};end`

type DeviceName = keyof typeof devices

/** The song page, in English, on a device like `name` (its screen, agent and touch, in this project's Chromium). */
async function openSongPage(browser: Browser, name: DeviceName): Promise<Page> {
  const { userAgent, viewport, deviceScaleFactor, isMobile, hasTouch } =
    devices[name]
  const context = await browser.newContext({
    userAgent,
    viewport,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  })
  await context.addInitScript(() => {
    localStorage.setItem('church-hub-language', 'en')
  })
  await context.route('**/sync/song-links/**', (route) =>
    route.fulfill({ status: 404 }),
  )
  const page = await context.newPage()
  await page.goto(`${publicApp.url}${SONG_PAGE}`)
  await expect(page.getByTestId('session-notice')).toBeVisible()
  return page
}

/** The app mark in the page's own header (the banner has one too). */
const pageHeaderMark = (page: Page) =>
  page.locator('header').getByTestId('app-mark')

/** Waits until the banner would be there, then holds that it isn't, nor its code. */
async function expectNoBanner(page: Page) {
  await page.waitForLoadState('networkidle')
  await expect(page.getByTestId('app-banner')).toHaveCount(0)
  const { paths } = await scriptsLoaded(page)
  expect(paths).not.toContain(await publicApp.chunkPath(BANNER_CODE))
}

test.describe
  .serial('Open in the app', () => {
    test.beforeAll(async () => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('the hub serves the files iOS and Android verify its links with, as JSON', async ({
      request,
    }) => {
      const association = await request.get(
        `${publicApp.url}/.well-known/apple-app-site-association`,
        { maxRedirects: 0 },
      )
      expect(association.status()).toBe(200)
      expect(association.headers()['content-type']).toBe('application/json')
      const [details] = (await association.json()).applinks.details
      expect(details.appIDs).toEqual(['CKFK7S3569.ro.radiocrestin.churchhub'])
      const excluded = details.components
        .filter((component: { exclude?: boolean }) => component.exclude)
        .map((component: { '/': string }) => component['/'])
      expect(excluded).toEqual(
        expect.arrayContaining([
          '/',
          '/en',
          '/en/*',
          '/landing/*',
          '/api/*',
          '/cdn/*',
          '/demo',
          '/demo/*',
          '/login',
          '/login/*',
          '/*/s/*',
          '/admin',
        ]),
      )
      // Invites open the app, which joins with them.
      expect(excluded).not.toContain('/join')
      expect(excluded).not.toContain('/*/join')
      // Every other path, read last: the web app's pages.
      expect(details.components.at(-1)).toEqual({ '/': '*' })

      const assetLinks = await request.get(
        `${publicApp.url}/.well-known/assetlinks.json`,
        { maxRedirects: 0 },
      )
      expect(assetLinks.status()).toBe(200)
      expect(assetLinks.headers()['content-type']).toBe('application/json')
      expect(await assetLinks.json()).toEqual([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'ro.radiocrestin.churchhub',
            sha256_cert_fingerprints: [PLAY_SIGNING_KEY, UPLOAD_KEY],
          },
        },
      ])

      // The service worker never answers them with the app's page.
      const worker = await (await request.get(`${publicApp.url}/sw.js`)).text()
      expect(worker).toContain(String.raw`/^\/\.well-known\//`)
    })

    test('an Android phone gets the banner, opening the page it is on in the app', async ({
      browser,
    }) => {
      const page = await openSongPage(browser, 'Pixel 7')
      const banner = page.getByTestId('app-banner')
      await expect(banner).toBeVisible()
      await expect(banner).toContainText('Church Hub')
      await expect(banner).toContainText('Open this page in the app')
      const open = page.getByTestId('app-banner-open')
      await expect(open).toHaveText('Open')
      await expect(open).toHaveAttribute('href', intentTo(SONG_PAGE))
      // At the top, so the page's own bottom bar stays clear; the page's
      // header moves down below it.
      const bannerBox = await banner.boundingBox()
      expect(bannerBox?.y).toBe(0)
      await expect
        .poll(async () => (await pageHeaderMark(page).boundingBox())?.y)
        .toBeGreaterThanOrEqual(bannerBox?.height ?? Number.NaN)
      const dismiss = await page.getByTestId('app-banner-dismiss').boundingBox()
      expect(dismiss?.height).toBeGreaterThanOrEqual(44)
      expect(dismiss?.width).toBeGreaterThanOrEqual(44)
      const { paths } = await scriptsLoaded(page)
      expect(paths).toContain(await publicApp.chunkPath(BANNER_CODE))

      // The app moves the address without a reload: the button follows it,
      // a screen link's key (its hash) included. Kept from leaving the page.
      const screenPage = '/grace-church/screen/e2e-screen#g=e2e-key'
      await page.evaluate((path) => {
        window.addEventListener('click', (event) => event.preventDefault())
        window.history.pushState(null, '', path)
      }, screenPage)
      await open.click()
      await expect(open).toHaveAttribute('href', intentTo(screenPage))
      await page.context().close()
    })

    test('closed once, the banner stays closed', async ({ browser }) => {
      const page = await openSongPage(browser, 'Pixel 7')
      await page.getByTestId('app-banner-dismiss').click()
      await expect(page.getByTestId('app-banner')).toHaveCount(0)
      // The page's header back at the top.
      await expect
        .poll(async () => (await pageHeaderMark(page).boundingBox())?.y)
        .toBeLessThan(56)

      await page.reload()
      await expect(page.getByTestId('session-notice')).toBeVisible()
      await expectNoBanner(page)
      await page.context().close()
    })

    test('a computer gets no banner, nor its code', async ({ browser }) => {
      const page = await openSongPage(browser, 'Desktop Chrome')
      await expectNoBanner(page)
      await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveCount(0)
      await page.context().close()
    })

    test('an iPhone gets Safari’s Smart App Banner, opening the page it is on in the app', async ({
      browser,
    }) => {
      const page = await openSongPage(browser, 'iPhone 15')
      await expectNoBanner(page)
      await expect(
        page.locator('meta[name="apple-itunes-app"]'),
      ).toHaveAttribute(
        'content',
        `app-id=6846588018, app-argument=${publicApp.url}${SONG_PAGE}`,
      )
      await page.context().close()
    })
  })
