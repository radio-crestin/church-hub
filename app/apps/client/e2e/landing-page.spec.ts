import { type BrowserContext, expect, type Page, test } from '@playwright/test'

import { LandingServer } from './helpers/landing-page'

/**
 * The public landing page (app/apps/landing), built against saved releases
 * (fixtures/landing-releases.json) and served as static files. GitHub is
 * never called: the API answers from the test or not at all.
 */

const RELEASES = 'https://github.com/radio-crestin/church-hub/releases'
const download = (tag: string, file: string) =>
  `${RELEASES}/download/${tag}/${file}`

const AGENTS = {
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
}

const landing = new LandingServer()

test.describe('Landing page', () => {
  test.describe.configure({ mode: 'serial' })
  test.use({ storageState: { cookies: [], origins: [] } })

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    await landing.start()
  })
  test.afterAll(() => landing.stop())

  /** GitHub's API unreachable: the page keeps the links of its build. */
  async function offline(context: BrowserContext) {
    await context.route('https://api.github.com/**', (route) => route.abort())
  }

  async function openAs(
    browser: import('@playwright/test').Browser,
    userAgent: string,
    path = '/',
    viewport = { width: 1440, height: 900 },
  ): Promise<{ context: BrowserContext; page: Page }> {
    const context = await browser.newContext({ userAgent, viewport })
    await offline(context)
    if (userAgent !== AGENTS.windows) {
      // Safari has no client hints: the agent string is all it says.
      await context.addInitScript(() =>
        Object.defineProperty(Navigator.prototype, 'userAgentData', {
          get: () => undefined,
        }),
      )
    }
    const page = await context.newPage()
    await page.goto(`${landing.url}${path}`)
    return { context, page }
  }

  test("runs under production's security headers: nothing it loads is blocked", async ({
    browser,
  }) => {
    for (const path of ['/', '/en/']) {
      const context = await browser.newContext()
      const blocked: string[] = []
      await context.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (event) =>
          console.error(
            `CSP blocked ${event.effectiveDirective} ${event.blockedURI}`,
          ),
        ),
      )
      // GitHub's API answers, as it does for a visitor.
      await context.route('https://api.github.com/**', (route) =>
        route.fulfill({ json: [] }),
      )
      const page = await context.newPage()
      page.on('console', (message) => {
        if (message.text().startsWith('CSP blocked')) {
          blocked.push(message.text())
        }
      })
      const response = await page.goto(`${landing.url}${path}`)
      expect(response?.headers()['content-security-policy']).toContain(
        "script-src 'self' 'sha256-",
      )
      await page.waitForLoadState('networkidle')
      expect(blocked, path).toEqual([])
      await context.close()
    }
  })

  test('says what Church Hub is, in Romanian at / and English at /en/', async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, AGENTS.windows)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Cântările și Biblia, pe ecranul bisericii.',
    )
    await expect(page).toHaveTitle(/Church Hub/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://hub.radiocrestin.ro/',
    )
    await expect(
      page.locator('link[rel="alternate"][hreflang="en"]'),
    ).toHaveAttribute('href', 'https://hub.radiocrestin.ro/en/')
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https:\/\/hub\.radiocrestin\.ro\/landing\/og\/og-ro-[0-9a-f]+\.png$/,
    )
    await expect(
      page.getByRole('link', { name: 'Conectează-te' }),
    ).toHaveAttribute('href', '/login')
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'GitHub' }),
    ).toHaveAttribute('href', 'https://github.com/radio-crestin/church-hub')

    await page.getByRole('link', { name: 'Read this page in English' }).click()
    await expect(page).toHaveURL(`${landing.url}/en/`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      "Songs and the Bible, on your church's screen.",
    )
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login',
    )
    await context.close()
  })

  test('offers each installer of the newest release, a stable one first', async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, AGENTS.windows)
    const link = (platform: string) =>
      page.locator(`[data-download="${platform}"]`)
    await expect(link('macos-arm64')).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-macos-arm64-v-9.9.1.dmg'),
    )
    await expect(link('macos-x64')).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-macos-x64-v-9.9.1.dmg'),
    )
    // The stable release wins over a newer pre-release that has it too.
    await expect(link('windows-x64')).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-windows-x64-v-9.9.1.exe'),
    )
    // Only a pre-release has Linux: that one, never the draft.
    await expect(link('linux-x64')).toHaveAttribute(
      'href',
      download('v9.9.2', 'church-hub-linux-x64-v-9.9.2.AppImage'),
    )
    // A pre-release's installer says it is one.
    await expect(page.locator('[data-platform="linux-x64"]')).toContainText(
      'v9.9.2 · versiune de test',
    )
    await expect(
      page.locator('[data-platform="windows-x64"]'),
    ).not.toContainText('versiune de test')
    await expect(
      page
        .locator('#download')
        .getByText('Versiunea 9.9.1, publicată pe 2 martie 2026.'),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Toate versiunile, pe GitHub' }),
    ).toHaveAttribute('href', RELEASES)
    await context.close()
  })

  test("the hero downloads the visitor's installer and marks their system", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, AGENTS.windows)
    const hero = page.locator('[data-hero-download]')
    await expect(hero).toHaveText('Descarcă pentru Windows')
    await expect(hero).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-windows-x64-v-9.9.1.exe'),
    )
    await expect(page.getByText('Versiunea 9.9.1, 2 martie 2026')).toBeVisible()
    const row = page.locator('[data-platform="windows-x64"]')
    await expect(row).toHaveAttribute('data-current', '')
    await expect(row.getByText('Sistemul tău')).toBeVisible()
    await context.close()

    const mac = await openAs(browser, AGENTS.mac)
    await expect(mac.page.locator('[data-hero-download]')).toHaveText(
      'Descarcă pentru macOS',
    )
    await expect(mac.page.locator('[data-hero-download]')).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-macos-arm64-v-9.9.1.dmg'),
    )
    await mac.context.close()
  })

  test('a phone is told Church Hub runs on the church computer', async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, AGENTS.iphone, '/', {
      width: 390,
      height: 844,
    })
    await expect(
      page.getByText('Church Hub se instalează pe calculatorul bisericii.'),
    ).toBeVisible()
    await expect(page.locator('[data-hero-download]')).toHaveAttribute(
      'href',
      '#download',
    )
    await expect(page.locator('[data-current]')).toHaveCount(0)
    // Nothing is wider than the phone.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBe(0)
    await context.close()
  })

  test('a newer release on GitHub replaces the one the page was built with', async ({
    browser,
  }) => {
    const context = await browser.newContext({ userAgent: AGENTS.windows })
    await context.route('https://api.github.com/**', (route) =>
      route.fulfill({
        json: {
          tag_name: 'v9.9.3',
          draft: false,
          prerelease: false,
          published_at: '2026-04-01T09:00:00Z',
          html_url: `${RELEASES}/tag/v9.9.3`,
          assets: [
            {
              name: 'church-hub-windows-x64-v-9.9.3.exe',
              browser_download_url: download(
                'v9.9.3',
                'church-hub-windows-x64-v-9.9.3.exe',
              ),
            },
          ],
        },
      }),
    )
    const page = await context.newPage()
    await page.goto(`${landing.url}/en/`)
    await expect(page.locator('[data-hero-download]')).toHaveAttribute(
      'href',
      download('v9.9.3', 'church-hub-windows-x64-v-9.9.3.exe'),
    )
    await expect(page.getByText('Version 9.9.3, 1 April 2026')).toBeVisible()
    // An installer the new release lacks keeps the build's link.
    await expect(page.locator('[data-download="linux-x64"]')).toHaveAttribute(
      'href',
      download('v9.9.2', 'church-hub-linux-x64-v-9.9.2.AppImage'),
    )
    await context.close()
  })

  test('Previous, Next and the arrow keys move the slide, as in the app', async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, AGENTS.windows)
    const stage = page.locator('[data-stage]')
    const position = stage.locator('[data-position]')
    const activeSlide = stage.locator('[data-slide][data-active]')
    await expect(position).toHaveText('Slide 1 din 4')

    await stage.getByRole('button', { name: 'Următorul' }).click()
    await expect(position).toHaveText('Slide 2 din 4')
    await expect(activeSlide).toContainText('Serafimii laude Îți cântă-n cor')
    await expect(stage.locator('[data-caption][data-active]')).toContainText(
      'Do major',
    )

    await page.keyboard.press('ArrowRight')
    await expect(position).toHaveText('Slide 3 din 4')
    await expect(activeSlide).toContainText('Ioan 3:16')

    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await stage.getByRole('button', { name: 'Anteriorul' }).click()
    await expect(position).toHaveText('Slide 4 din 4')
    await expect(activeSlide).toContainText('Bine ați venit!')
    await context.close()
  })

  test('screenshots are real, described, sized and lazy, in both themes', async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, AGENTS.windows)
    const images = page.locator('main img')
    expect(await images.count()).toBeGreaterThanOrEqual(6)
    for (const image of await images.all()) {
      await expect(image).toHaveAttribute('alt', /Church Hub.{10,}/)
      await expect(image).toHaveAttribute('width', /^\d+$/)
      await expect(image).toHaveAttribute('height', /^\d+$/)
      await expect(image).toHaveAttribute('loading', 'lazy')
    }
    await expect(
      page.locator('main picture source[media="(prefers-color-scheme: dark)"]'),
    ).toHaveCount(2 * (await images.count()))

    const operator = page.getByRole('img', {
      name: /refrenul afișat în mijloc/,
    })
    await operator.scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        operator.evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0)

    await page.getByText('Merge fără internet?').click()
    await expect(
      page.getByText('Cântările, Biblia și proiecția merg pe calculatorul'),
    ).toBeVisible()
    await context.close()
  })

  test('robots.txt and sitemap.xml point search engines at both pages', async ({
    request,
  }) => {
    const robots = await request.get(`${landing.url}/robots.txt`)
    expect(await robots.text()).toContain(
      'Sitemap: https://hub.radiocrestin.ro/sitemap.xml',
    )
    const sitemap = await (
      await request.get(`${landing.url}/sitemap.xml`)
    ).text()
    expect(sitemap).toContain('<loc>https://hub.radiocrestin.ro/</loc>')
    expect(sitemap).toContain('<loc>https://hub.radiocrestin.ro/en/</loc>')
  })
})
