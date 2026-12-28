import { type BrowserContext, expect, type Page, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { inAppPage, withPage } from './helpers/sidebar-setting'
import { SYNC_BUCKET, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * A custom page on another site keeps its own cookies and storage in its
 * frame (allow-scripts and allow-same-origin), so a sign-in there holds.
 * Should that site redirect the frame to the hub (the web app's own
 * origin), the hub shows nothing in it: its pages, its backend's answers
 * and its bucket's files (/cdn) all refuse frames, and /cdn serves a
 * stored file as a download in a sandbox. So a page that ends up on the
 * hub can't read the app's storage or lift its frame's sandbox.
 */

const s3 = new FakeS3()
const service = new SyncService()
const hub = new PublicAppServer(service.url)

const OUTSIDE = 'https://outside.e2e.test'
/** What a file someone stored would try, were it run in the frame. */
const SCRIPT_MARK = 'e2e-framed-script'
const STORED_FILE = `churches/e2e-redirect/media/page.html`
const STORED_HTML = `<!doctype html><script>
  try { localStorage.setItem('${SCRIPT_MARK}', location.href) } catch {}
  try {
    parent.document.querySelector('iframe').removeAttribute('sandbox')
    parent.document.title = '${SCRIPT_MARK}'
  } catch {}
</script>`

/** Where each custom page's site sends its frame on the hub. */
const REDIRECTS = {
  custom_e2e_to_cdn: `/cdn/${STORED_FILE}`,
  custom_e2e_to_api: '/api/health',
  custom_e2e_to_app: '/login',
} as const

/** The guest web app's sidebar with one custom page per redirect. */
async function addRedirectingPages(page: Page) {
  const setting = await pageApi(
    page,
    'GET',
    '/api/settings/app_settings/sidebar_configuration',
  )
  let sidebar = (setting.json?.data as { value: string }).value
  for (const id of Object.keys(REDIRECTS)) {
    sidebar = withPage(sidebar, inAppPage(id, id, `${OUTSIDE}/${id}`))
  }
  const saved = await pageApi(page, 'POST', '/api/settings/app_settings', {
    key: 'sidebar_configuration',
    value: sidebar,
  })
  expect(saved.status).toBe(200)
}

/** The outside site: each page redirects its frame to its hub URL. */
async function redirectToHub(context: BrowserContext) {
  await context.route(`${OUTSIDE}/**`, (route) => {
    const id = new URL(route.request().url()).pathname.slice(1)
    const target = REDIRECTS[id as keyof typeof REDIRECTS]
    return route.fulfill({
      status: 302,
      headers: { Location: `${hub.url}${target}` },
    })
  })
}

test.describe
  .serial('A custom page redirected to the hub', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, { ALLOWED_ORIGINS: hub.url })
      // A file someone stored under a church's public prefix.
      s3.objects.set(`/${SYNC_BUCKET}/${STORED_FILE}`, Buffer.from(STORED_HTML))
      await hub.start()
    })

    test.afterAll(async () => {
      await hub.stop()
      await service.dispose()
      await s3.stop()
    })

    test('a custom page redirected to the hub’s pages, API or bucket is shown in no frame and its script never runs; /cdn serves a stored file as a download in a sandbox', async ({
      browser,
      request,
    }) => {
      const context = await browser.newContext()
      await redirectToHub(context)
      const page = await context.newPage()
      await page.goto(hub.url)
      await waitForApp(page)
      await addRedirectingPages(page)
      await page.reload()
      await waitForApp(page)
      const title = await page.title()

      for (const [id, target] of Object.entries(REDIRECTS)) {
        await test.step(`${target}: shown in no frame`, async () => {
          // Opened from the menu (on the hub, an address like /custom-page/…
          // is a church's). The frame's navigation ends refused (or, for a
          // stored file, as a download), never as a page.
          const refused = context.waitForEvent('requestfailed', (request) =>
            request.isNavigationRequest(),
          )
          await page
            .getByTestId('main-sidebar')
            .getByTestId(`sidebar-link-${id}`)
            .click()
          // The pages opened before it stay in the document, hidden.
          const frame = page.locator(`iframe[title="${id}"]`)
          await expect(frame).toBeVisible()
          await expect(frame).toHaveAttribute('sandbox', /allow-same-origin/)
          const sandbox = await frame.getAttribute('sandbox')
          expect((await refused).failure()?.errorText).toMatch(
            /ERR_BLOCKED_BY_RESPONSE|ERR_ABORTED/,
          )
          expect(page.frames().map((shown) => shown.url())).not.toContain(
            `${hub.url}${target}`,
          )

          // What the hub answers there refuses every frame.
          const answer = await context.request.get(`${hub.url}${target}`)
          expect(answer.headers()['content-security-policy']).toContain(
            "frame-ancestors 'none'",
          )

          // Nothing ran on the app's origin: its storage and the frame's
          // sandbox are as they were. (A script that ran would have done
          // so by now: give it a moment, there is no event to wait for.)
          await page.waitForTimeout(500)
          expect(
            await page.evaluate(
              (mark) => localStorage.getItem(mark),
              SCRIPT_MARK,
            ),
          ).toBeNull()
          await expect(frame).toHaveAttribute('sandbox', sandbox ?? '')
          expect(await page.title()).toBe(title)
        })
      }
      await context.close()

      const response = await request.get(`${hub.url}/cdn/${STORED_FILE}`)
      expect(response.status()).toBe(200)
      expect(response.headers()['content-type']).toBe(
        'application/octet-stream',
      )
      expect(response.headers()['content-disposition']).toBe('attachment')
      expect(response.headers()['content-security-policy']).toBe(
        "sandbox; default-src 'none'; frame-ancestors 'none'",
      )
      expect(response.headers()['x-content-type-options']).toBe('nosniff')
    })
  })
