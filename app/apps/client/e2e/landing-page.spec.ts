import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { LandingServer } from './helpers/landing-page'

/**
 * The public landing page (app/apps/landing), built against saved releases
 * (fixtures/landing-releases.json) and served as static files with
 * production's security headers. GitHub is never called: the API answers
 * from the test or not at all.
 */

const REPO = 'https://github.com/radio-crestin/church-hub'
const RELEASES = `${REPO}/releases`
const download = (tag: string, file: string) =>
  `${RELEASES}/download/${tag}/${file}`

const CHROME_VERSION = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0'
const AGENTS = {
  windowsChrome: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME_VERSION} Safari/537.36`,
  macChrome: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME_VERSION} Safari/537.36`,
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  linuxFirefox:
    'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  googlebot:
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
}

/** What Chromium's client hints say; null: a browser without them (Safari, Firefox). */
type ClientHints = { platform: string; architecture: 'x86' | 'arm' } | null

interface Visitor {
  userAgent: string
  hints: ClientHints
  /** navigator.languages, in order of preference. */
  languages?: string[]
  viewport?: { width: number; height: number }
  /** GitHub's API: unreachable unless given (latest release, star count). */
  latestRelease?: object
  stars?: number
  /** The hero's tour plays on its own only without reduced motion (default: reduced, so pages hold still). */
  motion?: 'reduce' | 'no-preference'
}

const WINDOWS_X64: Visitor = {
  userAgent: AGENTS.windowsChrome,
  hints: { platform: 'Windows', architecture: 'x86' },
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

  async function newVisitor(
    browser: Browser,
    visitor: Visitor,
  ): Promise<BrowserContext> {
    const context = await browser.newContext({
      userAgent: visitor.userAgent,
      viewport: visitor.viewport ?? { width: 1440, height: 900 },
      reducedMotion: visitor.motion ?? 'reduce',
    })
    await context.addInitScript(
      ({ hints, languages }) => {
        const userAgentData = hints && {
          platform: hints.platform,
          mobile: false,
          brands: [],
          getHighEntropyValues: async () => ({ ...hints, bitness: '64' }),
        }
        Object.defineProperty(Navigator.prototype, 'userAgentData', {
          get: () => userAgentData ?? undefined,
        })
        Object.defineProperty(Navigator.prototype, 'languages', {
          get: () => languages,
        })
      },
      { hints: visitor.hints, languages: visitor.languages ?? ['ro-RO'] },
    )
    // No web app behind this landing (landing-demo.spec.ts has one): the
    // demo a wide screen preloads answers nothing.
    await context.route(/\/demo(\/screen)?(\?.*)?$/, (route) =>
      route.fulfill({ status: 204 }),
    )
    await context.route('https://api.github.com/**', (route) => {
      const url = route.request().url()
      if (url.endsWith('/releases/latest') && visitor.latestRelease) {
        return route.fulfill({ json: visitor.latestRelease })
      }
      if (url.endsWith('/repos/radio-crestin/church-hub') && visitor.stars) {
        return route.fulfill({ json: { stargazers_count: visitor.stars } })
      }
      return route.abort()
    })
    return context
  }

  async function open(
    browser: Browser,
    visitor: Visitor,
    path = '/',
  ): Promise<{ context: BrowserContext; page: Page }> {
    const context = await newVisitor(browser, visitor)
    const page = await context.newPage()
    await page.goto(`${landing.url}${path}`)
    return { context, page }
  }

  const hero = (page: Page) => page.locator('#hero-title + * [data-cta]')
  const heroLink = (page: Page) => hero(page).locator('[data-cta-link]')
  const heroLabel = (page: Page) => hero(page).locator('[data-cta-label]')

  test("runs under production's security headers: nothing it loads is blocked", async ({
    browser,
  }) => {
    for (const [path, language] of [
      ['/', 'ro'],
      ['/en/', 'en'],
    ]) {
      const context = await browser.newContext()
      const blocked: string[] = []
      // The page's own language: no redirect to the other one.
      await context.addInitScript(
        (languages) =>
          Object.defineProperty(Navigator.prototype, 'languages', {
            get: () => languages,
          }),
        [language],
      )
      await context.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (event) =>
          // biome-ignore lint/suspicious/noConsole: the page's console is how the spec hears of a violation
          console.error(
            `CSP blocked ${event.effectiveDirective} ${event.blockedURI}`,
          ),
        ),
      )
      // GitHub's API answers, as it does for a visitor.
      await context.route('https://api.github.com/**', (route) =>
        route.fulfill({ json: {} }),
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
      expect(page.url()).toBe(`${landing.url}${path}`)
      expect(blocked, path).toEqual([])
      await context.close()
    }
  })

  test('says what Church Hub is, in Romanian at / and English at /en/', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, WINDOWS_X64)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Cântările și Biblia pe ecranul bisericii',
    )
    await expect(page).toHaveTitle(/Church Hub/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://hub.radiocrestin.ro/',
    )
    await expect(
      page.locator('link[rel="alternate"][hreflang="en"]'),
    ).toHaveAttribute('href', 'https://hub.radiocrestin.ro/en/')
    await expect(
      page.locator('link[rel="alternate"][hreflang="x-default"]'),
    ).toHaveAttribute('href', 'https://hub.radiocrestin.ro/')
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https:\/\/hub\.radiocrestin\.ro\/landing\/og\/og-ro-[0-9a-f]+\.png$/,
    )
    const banner = page.getByRole('banner')
    await expect(
      banner.getByRole('link', { name: 'Conectează-te' }),
    ).toHaveAttribute('href', '/present?signin')

    await banner.getByRole('link', { name: 'EN', exact: true }).click()
    await expect(page).toHaveURL(`${landing.url}/en/`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Songs and the Bible on your church’s screen',
    )
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Sign in' }),
    ).toHaveAttribute('href', '/present?signin')
    await context.close()
  })

  test('GitHub is a button in the header only, with its stars once GitHub answers', async ({
    browser,
  }) => {
    const offline = await open(browser, WINDOWS_X64)
    const headerButton = offline.page
      .getByRole('banner')
      .getByRole('link', { name: /GitHub/ })
      .first()
    await expect(headerButton).toHaveAttribute('href', REPO)
    // No answer from GitHub: no count, no empty badge.
    await expect(offline.page.locator('[data-stars]').first()).toBeHidden()
    // The download is the page's one call to action (its installers are on
    // GitHub's releases): the repository is a text link further down.
    await expect(offline.page.locator('main .github-button')).toHaveCount(0)
    await expect(
      offline.page.locator(`#hero-title + * a[href="${REPO}"]`),
    ).toHaveCount(0)
    await expect(
      offline.page.locator('main').getByRole('link', { name: 'Vezi codul' }),
    ).toHaveAttribute('href', REPO)
    await offline.context.close()

    const { context, page } = await open(browser, { ...WINDOWS_X64, stars: 42 })
    const stars = page.getByRole('banner').locator('[data-stars]').first()
    await expect(stars).toBeVisible()
    await expect(stars).toContainText('42')
    await expect(
      page
        .getByRole('banner')
        .getByRole('link', { name: /Stele pe GitHub: 42/ }),
    ).toHaveAttribute('href', REPO)
    await context.close()
  })

  test('lists each installer of the newest release with its size, a stable one first', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, WINDOWS_X64)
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
    await expect(page.locator('[data-platform="macos-arm64"]')).toContainText(
      'v9.9.1 · 59 MB',
    )
    // A pre-release's installer says it is one.
    await expect(page.locator('[data-platform="linux-x64"]')).toContainText(
      'v9.9.2 · 91 MB · versiune de test',
    )
    await expect(
      page.locator('[data-platform="windows-x64"]'),
    ).not.toContainText('versiune de test')
    // No release builds for Windows on ARM: no row for it.
    await expect(page.locator('[data-platform="windows-arm64"]')).toBeHidden()
    await expect(
      page.locator('#download').getByText('Publicată la 2 martie 2026.'),
    ).toBeVisible()
    await expect(
      page.locator('#download').getByRole('link', {
        name: 'Toate versiunile pe GitHub',
      }),
    ).toHaveAttribute('href', RELEASES)
    // The Mac installers are signed and notarized: no Terminal step to open
    // them. Linux still needs its file made executable.
    await expect(page.locator('#download code')).toHaveCount(0)
    await expect(page.locator('#download')).not.toContainText('xattr')
    await expect(page.locator('.download-panel')).toContainText('chmod +x')
    await context.close()
  })

  test("the hero downloads the installer for the visitor's system and chip", async ({
    browser,
  }) => {
    const cases: {
      name: string
      visitor: Visitor
      label: string
      href: string
      meta: string
      note?: string
      current: string
    }[] = [
      {
        name: 'Windows x64',
        visitor: WINDOWS_X64,
        label: 'Descarcă pentru Windows (64 de biți)',
        href: download('v9.9.1', 'church-hub-windows-x64-v-9.9.1.exe'),
        meta: 'Versiunea 9.9.1 · 53 MB · .exe',
        current: 'windows-x64',
      },
      {
        name: 'Windows on ARM, with no ARM build',
        visitor: {
          userAgent: AGENTS.windowsChrome,
          hints: { platform: 'Windows', architecture: 'arm' },
        },
        label: 'Descarcă pentru Windows (64 de biți)',
        href: download('v9.9.1', 'church-hub-windows-x64-v-9.9.1.exe'),
        meta: 'Versiunea 9.9.1 · 53 MB · .exe',
        note: 'Nu există încă o versiune pentru ARM. Windows 11 pe ARM poate rula această versiune de 64 de biți prin emulare.',
        current: 'windows-x64',
      },
      {
        name: 'macOS on Apple Silicon',
        visitor: {
          userAgent: AGENTS.macChrome,
          hints: { platform: 'macOS', architecture: 'arm' },
        },
        label: 'Descarcă pentru macOS (Apple Silicon)',
        href: download('v9.9.1', 'church-hub-macos-arm64-v-9.9.1.dmg'),
        meta: 'Versiunea 9.9.1 · 59 MB · .dmg',
        current: 'macos-arm64',
      },
      {
        name: 'macOS on Intel',
        visitor: {
          userAgent: AGENTS.macChrome,
          hints: { platform: 'macOS', architecture: 'x86' },
        },
        label: 'Descarcă pentru macOS (Intel)',
        href: download('v9.9.1', 'church-hub-macos-x64-v-9.9.1.dmg'),
        meta: 'Versiunea 9.9.1 · 61 MB · .dmg',
        current: 'macos-x64',
      },
      {
        name: 'Linux',
        visitor: { userAgent: AGENTS.linuxFirefox, hints: null },
        label: 'Descarcă pentru Linux (AppImage)',
        href: download('v9.9.2', 'church-hub-linux-x64-v-9.9.2.AppImage'),
        meta: 'Versiunea 9.9.2 · 91 MB · .AppImage',
        current: 'linux-x64',
      },
    ]
    for (const expected of cases) {
      await test.step(expected.name, async () => {
        const { context, page } = await open(browser, expected.visitor)
        await expect(heroLabel(page)).toHaveText(expected.label)
        await expect(heroLink(page)).toHaveAttribute('href', expected.href)
        await expect(hero(page).locator('[data-cta-meta]')).toHaveText(
          expected.meta,
        )
        const note = hero(page).locator('[data-cta-note]')
        if (expected.note) await expect(note).toContainText(expected.note)
        else await expect(note).toBeHidden()
        // The closing download button says the same.
        await expect(page.locator('#download [data-cta-link]')).toHaveAttribute(
          'href',
          expected.href,
        )
        const row = page.locator(`[data-platform="${expected.current}"]`)
        await expect(row).toHaveAttribute('data-current', '')
        await expect(row.getByText('Sistemul tău')).toBeVisible()
        await context.close()
      })
    }
  })

  test('Safari cannot tell an Intel Mac: Apple Silicon first, Intel one click away', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, {
      userAgent: AGENTS.macSafari,
      hints: null,
    })
    await expect(heroLabel(page)).toHaveText(
      'Descarcă pentru macOS (Apple Silicon)',
    )
    await expect(heroLink(page)).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-macos-arm64-v-9.9.1.dmg'),
    )
    await expect(hero(page).locator('[data-cta-note]')).toContainText(
      'Ai un Mac cu procesor Intel?',
    )
    await expect(
      hero(page).getByRole('link', { name: 'Descarcă pentru Intel' }),
    ).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-macos-x64-v-9.9.1.dmg'),
    )
    await context.close()
  })

  test('Windows on ARM gets the ARM build once a release has one', async ({
    browser,
  }) => {
    const arm = (file: string) => download('v9.9.3', file)
    const { context, page } = await open(browser, {
      userAgent: AGENTS.windowsChrome,
      hints: { platform: 'Windows', architecture: 'arm' },
      latestRelease: {
        tag_name: 'v9.9.3',
        draft: false,
        prerelease: false,
        published_at: '2026-04-01T09:00:00Z',
        html_url: `${RELEASES}/tag/v9.9.3`,
        assets: [
          {
            name: 'church-hub-windows-x64-v-9.9.3.exe',
            browser_download_url: arm('church-hub-windows-x64-v-9.9.3.exe'),
            size: 53_000_000,
          },
          {
            name: 'church-hub-windows-arm64-v-9.9.3.exe',
            browser_download_url: arm('church-hub-windows-arm64-v-9.9.3.exe'),
            size: 51_000_000,
          },
        ],
      },
    })
    await expect(heroLabel(page)).toHaveText('Descarcă pentru Windows (ARM)')
    await expect(heroLink(page)).toHaveAttribute(
      'href',
      arm('church-hub-windows-arm64-v-9.9.3.exe'),
    )
    await expect(hero(page).locator('[data-cta-meta]')).toHaveText(
      'Versiunea 9.9.3 · 51 MB · .exe',
    )
    await expect(hero(page).locator('[data-cta-note]')).toBeHidden()
    const row = page.locator('[data-platform="windows-arm64"]')
    await expect(row).toBeVisible()
    await expect(row).toHaveAttribute('data-current', '')
    await context.close()
  })

  test('a newer release on GitHub replaces the one the page was built with', async ({
    browser,
  }) => {
    const { context, page } = await open(
      browser,
      {
        ...WINDOWS_X64,
        languages: ['en-US'],
        latestRelease: {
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
      },
      '/en/',
    )
    await expect(heroLink(page)).toHaveAttribute(
      'href',
      download('v9.9.3', 'church-hub-windows-x64-v-9.9.3.exe'),
    )
    // GitHub gave no size: the button says what it knows.
    await expect(hero(page).locator('[data-cta-meta]')).toHaveText(
      'Version 9.9.3 · .exe',
    )
    await expect(page.getByText('Released on 1 April 2026.')).toBeVisible()
    // An installer the new release lacks keeps the build's link.
    await expect(page.locator('[data-download="linux-x64"]')).toHaveAttribute(
      'href',
      download('v9.9.2', 'church-hub-linux-x64-v-9.9.2.AppImage'),
    )
    await context.close()
  })

  test('a phone is told Church Hub runs on the church computer', async ({
    browser,
  }) => {
    for (const width of [360, 390]) {
      const { context, page } = await open(browser, {
        userAgent: AGENTS.iphone,
        hints: null,
        viewport: { width, height: 800 },
      })
      const note = hero(page).getByText(
        'Deschide pagina pe calculatorul bisericii ca să descarci și să instalezi Church Hub.',
      )
      await expect(note).toBeVisible()
      await expect(heroLink(page)).toHaveAttribute('href', '#download')
      // The note stays with the download; the web app, a phone's way in, follows it.
      const webApp = hero(page).getByRole('link', {
        name: 'Deschide aplicația web',
      })
      const noteBox = await note.boundingBox()
      const webAppBox = await webApp.boundingBox()
      expect(webAppBox?.y).toBeGreaterThan(
        (noteBox?.y ?? Number.POSITIVE_INFINITY) + (noteBox?.height ?? 0),
      )
      await expect(page.locator('#download [data-current]')).toHaveCount(0)
      await context.close()
    }
  })

  test('nothing is wider than a 360px window, the longest button names included', async ({
    browser,
  }) => {
    for (const [path, languages] of [
      ['/', ['ro-RO']],
      ['/en/', ['en-US']],
    ] as const) {
      const { context, page } = await open(
        browser,
        {
          ...WINDOWS_X64,
          languages: [...languages],
          viewport: { width: 360, height: 780 },
        },
        path,
      )
      // The top bar keeps sign-in on a phone; Download is the hero's.
      const isRo = path === '/'
      await expect(
        page.getByRole('banner').getByRole('link', {
          name: isRo ? 'Conectează-te' : 'Sign in',
        }),
      ).toBeVisible()
      await expect(
        page
          .getByRole('contentinfo')
          .getByRole('link', { name: isRo ? 'Conectează-te' : 'Sign in' }),
      ).toHaveAttribute('href', '/present?signin')
      // The phone's button names the system; the chip goes to the line below.
      await expect(hero(page).locator('[data-cta-label-short]')).toHaveText(
        path === '/' ? 'Descarcă pentru Windows' : 'Download for Windows',
      )
      await expect(hero(page).locator('.cta-meta')).toContainText(
        path === '/'
          ? '64 de biți (x64) · Versiunea 9.9.1'
          : '64-bit (x64) · Version 9.9.1',
      )
      const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter(
            (element) =>
              element.getBoundingClientRect().right > window.innerWidth + 0.5,
          )
          // Not the hidden, the scrolling code, nor a device in a church-day
          // room, which crops it at its edge.
          .filter(
            (element) =>
              !element.closest('[hidden], .hidden, code, .story-room > *'),
          )
          .map((element) => element.outerHTML.slice(0, 80)),
      )
      expect(overflowing, path).toEqual([])
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        path,
      ).toBe(0)
      await context.close()
    }
  })

  test.describe('opens in the visitor’s language', () => {
    test('a browser that prefers English is sent from / to /en/, keeping the anchor', async ({
      browser,
    }) => {
      const { context, page } = await open(
        browser,
        { ...WINDOWS_X64, languages: ['de-DE', 'en-US', 'ro'] },
        '/#download',
      )
      await expect(page).toHaveURL(`${landing.url}/en/#download`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await context.close()
    })

    test('a browser that prefers Romanian is sent from /en/ to /', async ({
      browser,
    }) => {
      const { context, page } = await open(
        browser,
        { ...WINDOWS_X64, languages: ['ro-RO', 'en-US'] },
        '/en/',
      )
      await expect(page).toHaveURL(`${landing.url}/`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
      await context.close()
    })

    test('a language chosen with the switch is remembered and wins', async ({
      browser,
    }) => {
      const { context, page } = await open(
        browser,
        { ...WINDOWS_X64, languages: ['en-US'] },
        '/',
      )
      await expect(page).toHaveURL(`${landing.url}/en/`)
      await page
        .getByRole('banner')
        .getByRole('link', { name: 'RO', exact: true })
        .click()
      await expect(page).toHaveURL(`${landing.url}/`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
      // Even a link to the English page opens the chosen language.
      await page.goto(`${landing.url}/en/`)
      await expect(page).toHaveURL(`${landing.url}/`)

      // The footer's switch changes the choice back.
      await page
        .getByRole('contentinfo')
        .getByRole('link', { name: 'EN', exact: true })
        .click()
      await expect(page).toHaveURL(`${landing.url}/en/`)
      await page.goto(`${landing.url}/`)
      await expect(page).toHaveURL(`${landing.url}/en/`)
      await context.close()
    })

    test('crawlers stay on the page they asked for', async ({ browser }) => {
      const { context, page } = await open(
        browser,
        { userAgent: AGENTS.googlebot, hints: null, languages: ['en-US'] },
        '/',
      )
      await page.waitForLoadState('networkidle')
      expect(page.url()).toBe(`${landing.url}/`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
      await context.close()
    })
  })

  const scene = (page: Page) => page.locator('[data-tour]')
  const activeStep = (page: Page, what: string) =>
    scene(page).locator(`${what}[data-active]`)
  const caption = (page: Page) => activeStep(page, '.tour-caption-row')
  const projected = (page: Page) => activeStep(page, '.stage [data-step]')
  const appScreen = (page: Page) => activeStep(page, '.app-state')
  /** A wide screen opens on the real app: the video tour, from its start, held there. */
  async function watchTour(page: Page) {
    await scene(page)
      .getByRole('button', { name: 'Urmărește un video demo' })
      .click()
    await expect(scene(page)).toHaveAttribute('data-mode', 'tour')
    await scene(page).locator('[data-tour-play]').click()
    await expect(scene(page)).toHaveAttribute('data-state', 'paused')
  }

  test('the hero shows the whole app window, large, its scene as tall as the screen under the header', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, WINDOWS_X64)
    const screen = scene(page).locator('.app-screen')
    const box = await screen.boundingBox()
    expect(box?.width).toBeGreaterThan(800)
    // All of it, controls included, fits the 900px screen under the header.
    const sceneBox = await scene(page).boundingBox()
    expect(sceneBox?.height).toBeGreaterThan(780)
    expect(sceneBox?.height).toBeLessThanOrEqual(900 - 56 - 32)
    // The window at its normal 16:10 shape, nothing cropped off its edges.
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(1.6, 1)
    // Until the real app is up, the view it opens on stands in for it.
    await expect(scene(page)).toHaveAttribute('data-mode', 'app')
    const image = appScreen(page).getByRole('img')
    await expect(image).toHaveAttribute('alt', /prima strofă pe ecran/)
    await expect
      .poll(() =>
        image.evaluate((img: HTMLImageElement) => [
          // To the hundredth: an encoded width rounds to whole pixels.
          Math.round((img.naturalWidth / img.naturalHeight) * 100) / 100,
          img.getBoundingClientRect().width,
        ]),
      )
      .toEqual([1.6, box?.width])
    // Crisp: the source the browser picks has a pixel for each it fills
    // (its width is in its name; naturalWidth is scaled by the srcset).
    await expect
      .poll(() =>
        image.evaluate((img: HTMLImageElement) => {
          const source = /-(\d+)-[0-9a-f]+\.(?:avif|webp)$/.exec(img.currentSrc)
          const filled = img.getBoundingClientRect().width * devicePixelRatio
          return Number(source?.[1] ?? 0) - filled
        }),
      )
      .toBeGreaterThanOrEqual(0)
    await context.close()
  })

  test("the video tour: the church's screen shows the app's live slide, step by step", async ({
    browser,
  }) => {
    const { context, page } = await open(browser, WINDOWS_X64)
    await watchTour(page)
    const steps = [
      { caption: 'Deschide Cântări', slide: '', screen: /Pagina Cântări/ },
      {
        caption: 'Caută „Cât de mare”',
        slide: '',
        screen: /Rezultatele căutării/,
      },
      {
        caption: 'prima strofă',
        slide: 'Cât de mare ești Isus, cât ești Tu de frumos!',
        screen: /prima strofă pe ecran/,
      },
      {
        caption: 'ca să afișezi refrenul',
        slide: 'Serafimii laude Îți cântă-n cor,',
        screen: /refrenul pe ecran/,
      },
      {
        caption: 'strofa a doua',
        slide: 'Vrednic ești să fi slăvit',
        screen: /strofa a doua pe ecran/,
      },
      {
        caption: 'pe telefon',
        slide: 'Serafimii laude Îți cântă-n cor,',
        screen: /de pe telefonul folosit ca telecomandă/,
      },
      {
        caption: 'Ioan 3:16',
        slide: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
        screen: /Biblia în Church Hub, cu Ioan 3:16/,
      },
      {
        caption: 'transmisiunea live pe YouTube',
        slide: 'Ioan 3:16',
        screen: /Pagina Transmisiune live/,
      },
    ]
    for (const [index, step] of steps.entries()) {
      await expect(caption(page)).toContainText(`${index + 1}/8`)
      await expect(caption(page)).toContainText(step.caption)
      await expect(appScreen(page).getByRole('img')).toHaveAttribute(
        'alt',
        step.screen,
      )
      // The app's screen and the church's change together.
      await expect(appScreen(page)).toHaveAttribute('data-step', String(index))
      await expect(projected(page)).toHaveAttribute('data-step', String(index))
      if (step.slide) await expect(projected(page)).toContainText(step.slide)
      else await expect(projected(page)).toHaveText('')
      if (index < steps.length - 1) {
        await scene(page).getByRole('button', { name: 'Pasul următor' }).click()
      }
    }
    // Live: the service on YouTube, on people's phones.
    await expect(
      activeStep(page, '.tour-phone').getByRole('img', { name: /YouTube/ }),
    ).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(caption(page)).toContainText('7/8')
    await expect(activeStep(page, '.tour-phone')).toHaveCount(0)
    await page.keyboard.press('ArrowLeft')
    await expect(caption(page)).toContainText('6/8')
    // The operator's phone as a remote.
    await expect(
      activeStep(page, '.tour-phone').getByRole('img', {
        name: /^Church Hub pe telefon/,
      }),
    ).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(caption(page)).toContainText('7/8')
    // A chapter of the progress bar jumps to its step.
    await scene(page)
      .getByRole('button', {
        name: /^Pasul 4: Apasă „Următorul” ca să afișezi refrenul/,
      })
      .click()
    await expect(caption(page)).toContainText('4/8')
    await context.close()
  })

  test('the video tour plays when asked, like a video: pause, Space, take over, resume', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, {
      ...WINDOWS_X64,
      motion: 'no-preference',
    })
    const play = scene(page).locator('[data-tour-play]')
    await scene(page).locator('.tour-bar').scrollIntoViewIfNeeded()
    // A wide screen opens on the real app: the tour waits to be asked.
    await expect(scene(page)).toHaveAttribute('data-mode', 'app')
    await expect(scene(page)).toHaveAttribute('data-state', 'idle')
    await scene(page)
      .getByRole('button', { name: 'Urmărește un video demo' })
      .click()
    await expect(scene(page)).toHaveAttribute('data-state', 'playing')
    await expect(play).toHaveText('Pauză')
    await expect(caption(page)).toContainText('1/8')
    // Each step stays three to five seconds, for its click and its caption.
    await expect(caption(page)).toContainText('2/8', { timeout: 9_000 })

    await play.click()
    await expect(scene(page)).toHaveAttribute('data-state', 'paused')
    await expect(play).toHaveText('Continuă turul')
    const fill = scene(page).locator('.tour-chapter[data-current] .tour-fill')
    await expect
      .poll(() =>
        fill.evaluate(
          (element) => getComputedStyle(element, '::after').animationPlayState,
        ),
      )
      .toBe('paused')

    // Space plays and pauses while the player is on screen.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('Space')
    await expect(scene(page)).toHaveAttribute('data-state', 'playing')
    await page.keyboard.press('Space')
    await expect(scene(page)).toHaveAttribute('data-state', 'paused')
    await page.keyboard.press('Space')

    // Clicking into the app hands control to the visitor (off the
    // "Try the app" button its middle shows under the pointer).
    await scene(page)
      .locator('.app-screen')
      .click({ position: { x: 40, y: 40 } })
    await expect(scene(page)).toHaveAttribute('data-state', 'paused')
    await play.click()
    await expect(scene(page)).toHaveAttribute('data-state', 'playing')

    // Restart goes back to the first step and plays.
    await scene(page).getByRole('button', { name: 'Repornește turul' }).click()
    await expect(caption(page)).toContainText('1/8')
    await expect(scene(page)).toHaveAttribute('data-state', 'playing')
    await context.close()
  })

  test('the video tour clicks like a person: the pointer reaches its target, then the window changes', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, {
      ...WINDOWS_X64,
      motion: 'no-preference',
    })
    await scene(page).locator('.tour-bar').scrollIntoViewIfNeeded()
    await expect(scene(page)).toHaveAttribute('data-mode', 'app')
    // Where the pointer is, and how long it took, when the first step's
    // screen shows.
    const atChange = page.evaluate(
      () =>
        new Promise<{
          x: number
          y: number
          tx: number
          ty: number
          ms: number
        }>((resolve) => {
          const screen = document.querySelector<HTMLElement>('.app-screen')
          const shot = screen?.querySelector<HTMLElement>(
            '.app-state[data-step="0"]',
          )
          const pointer = screen?.querySelector<HTMLElement>(
            '[data-tour-pointer]',
          )
          if (!screen || !shot || !pointer) throw new Error('no tour')
          const start = performance.now()
          new MutationObserver((_, observer) => {
            if (!shot.hasAttribute('data-active')) return
            observer.disconnect()
            const box = screen.getBoundingClientRect()
            const tip = pointer.getBoundingClientRect()
            resolve({
              x: tip.left - box.left,
              y: tip.top - box.top,
              tx: Number(shot.dataset.pointerX) * box.width,
              ty: Number(shot.dataset.pointerY) * box.height,
              ms: performance.now() - start,
            })
          }).observe(shot, {
            attributes: true,
            attributeFilter: ['data-active'],
          })
        }),
    )
    await scene(page)
      .getByRole('button', { name: 'Urmărește un video demo' })
      .click()
    // The caption first, then the reach and the click, then the screen.
    await expect(caption(page)).toContainText('1/8')
    const { x, y, tx, ty, ms } = await atChange
    expect(Math.abs(x - tx)).toBeLessThan(3)
    expect(Math.abs(y - ty)).toBeLessThan(3)
    expect(ms).toBeGreaterThan(300)
    await context.close()
  })

  test('on a phone the tour plays by itself, but waits under reduced motion and off screen', async ({
    browser,
  }) => {
    const PHONE: Visitor = {
      ...WINDOWS_X64,
      viewport: { width: 390, height: 844 },
    }
    const { context, page } = await open(browser, PHONE)
    await expect(scene(page)).toHaveAttribute('data-mode', 'tour')
    await expect(scene(page)).toHaveAttribute('data-state', 'idle')
    await expect(scene(page).locator('[data-tour-play]')).toHaveText('Redă')
    await expect(caption(page)).toContainText('1/8')
    await context.close()

    const moving = await open(browser, { ...PHONE, motion: 'no-preference' })
    // It starts once its captions are on screen, so no step passes unread.
    await expect(scene(moving.page)).toHaveAttribute('data-state', 'idle')
    await scene(moving.page).locator('.tour-bar').scrollIntoViewIfNeeded()
    await expect(scene(moving.page)).toHaveAttribute('data-playing', 'true')
    await moving.page.locator('#questions').scrollIntoViewIfNeeded()
    await expect(scene(moving.page)).toHaveAttribute('data-playing', 'false')
    await expect(scene(moving.page)).toHaveAttribute('data-state', 'playing')
    await moving.context.close()
  })

  test('on Save-Data a wide screen plays the video tour and loads nothing of the app', async ({
    browser,
  }) => {
    const context = await newVisitor(browser, WINDOWS_X64)
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'connection', {
        get: () => ({ saveData: true, effectiveType: '4g' }),
      }),
    )
    const page = await context.newPage()
    const demo: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/demo')) {
        demo.push(request.url())
      }
    })
    await page.goto(`${landing.url}/`)
    await page.waitForLoadState('networkidle')
    await expect(scene(page)).toHaveAttribute('data-mode', 'tour')
    await expect(caption(page)).toContainText('1/8')
    expect(demo).toEqual([])
    await context.close()
  })

  /**
   * The church day, in order: each chapter's anchor, its title and the
   * devices beside it, each showing a real screen (src/screenshots.ts) or,
   * on the church's screen, the slide the app projects, described in each
   * language, back to front.
   */
  const CHURCH_DAY = [
    {
      id: 'story-programs',
      title: { ro: 'Pregătește prezentarea', en: 'Prepare the presentation' },
      screens: [
        {
          screen: 'program',
          ro: 'Prezentarea „Duminică dimineața” în Church Hub, cu cântările și gamele lor și Ioan 3:16-18',
          en: 'The “Duminică dimineața” presentation in Church Hub, with its songs and their keys, and John 3:16-18',
        },
      ],
    },
    {
      id: 'story-phones',
      title: {
        ro: 'Telefonul devine telecomandă',
        en: 'Turn your phone into a remote',
      },
      projected: 'Serafimii laude Îți cântă-n cor,',
      screens: [
        {
          ro: 'Ecranul din sală, cu refrenul din „Cât de mare ești Isus”',
          en: 'The church screen, showing the chorus of “Cât de mare ești Isus”',
        },
        {
          screen: 'phone-songs',
          ro: 'Church Hub pe telefon, cu refrenul și butoanele „Anteriorul” și „Următorul”',
          en: 'Church Hub on a phone, with the chorus and the “Previous” and “Next” buttons',
        },
      ],
    },
    {
      id: 'story-screens',
      title: {
        ro: 'Pornește prezentarea din Proiecție',
        en: 'Start the presentation from Control room',
      },
      projected: 'Cât de mare ești Isus, cât ești Tu de frumos!',
      screens: [
        {
          screen: 'control-room-live',
          ro: 'Pagina Proiecție din Church Hub, cu prezentarea „Duminică dimineața” și prima strofă din „Cât de mare ești Isus” pe ecran',
          en: 'Control room in Church Hub, with the “Duminică dimineața” presentation and the first verse of “Cât de mare ești Isus” on screen',
        },
        {
          ro: 'Ecranul din sală, cu prima strofă și gama Do major',
          en: 'The church screen, with the first verse and its key, Do major',
        },
      ],
    },
    {
      id: 'story-songs',
      title: {
        ro: 'Găsește orice cântare din prima',
        en: 'Find any song on the first try',
      },
      screens: [
        {
          screen: 'songs-search',
          ro: 'Cântările din Church Hub: „izbavitorul vietii”, scris fără diacritice, găsește „Isus e Domnul E Salvatorul”, în Fa major, după un vers',
          en: 'Songs in Church Hub: “izbavitorul vietii”, typed without accents, finds “Isus e Domnul E Salvatorul”, in Fa major, by a line of its lyrics',
        },
      ],
    },
    {
      id: 'story-stage',
      title: {
        ro: 'Muzicienii văd gama pe scenă',
        en: 'Musicians read the key on stage',
      },
      screens: [
        {
          screen: 'stage-screen',
          ro: 'Ecranul de scenă din Church Hub, cu prima strofă din „Doamne sfinte Te mărim”, gama Re major, ora 10:10 și slide-ul următor dedesubt',
          en: 'The stage screen in Church Hub, with the first verse of “Doamne sfinte Te mărim”, its key, Re major, the time, 10:10, and the next slide below',
        },
      ],
    },
    {
      id: 'story-bible',
      title: { ro: 'Caută în Biblie', en: 'Search the Bible' },
      projected: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
      screens: [
        {
          screen: 'bible-search',
          ro: 'Biblia în Church Hub, cu Ioan 3:16 căutat și afișat pe ecran',
          en: 'The Bible in Church Hub, with John 3:16 searched and on screen',
        },
        {
          ro: 'Ecranul din sală, cu Ioan 3:16',
          en: 'The church screen, with John 3:16',
        },
      ],
    },
    {
      id: 'story-translation',
      title: {
        ro: 'Predica, pe limba fiecăruia',
        en: 'The sermon, in every listener’s language',
      },
      screens: [
        {
          screen: 'live-translation',
          ro: 'Pagina Traducere live din Church Hub, cu linkul pentru ascultători și traducerea din română în engleză, maghiară și ucraineană',
          en: 'The Live translation page in Church Hub, with the listeners’ link and Romanian translated into English, Hungarian, and Ukrainian',
        },
        {
          screen: 'listener',
          ro: 'Pagina ascultătorilor din Church Hub pe telefonul unui oaspete, cu predica tradusă în engleză',
          en: 'The Church Hub listeners’ page on a guest’s phone, with the sermon in English',
        },
      ],
    },
    {
      id: 'story-live',
      title: {
        ro: 'Transmisiune live pe YouTube cu OBS',
        en: 'Livestream on YouTube with OBS',
      },
      projected: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
      screens: [
        {
          ro: 'Ecranul din sală, cu Ioan 3:16',
          en: 'The church screen, with John 3:16',
        },
        {
          screen: 'livestream-scenes',
          ro: 'Scenele slujbei în pagina Transmisiune live din Church Hub, cu scena Biblie activă',
          en: 'The service’s scenes on the Livestream page in Church Hub, with the Biblie scene current',
        },
        {
          ro: 'Slujba transmisă live pe YouTube, pe un telefon: versetul Ioan 3:16 pe ecran și chatul live',
          en: 'The service streaming live on YouTube on a phone, with John 3:16 on screen and the live chat',
        },
      ],
    },
    {
      id: 'story-history',
      title: {
        ro: 'Vezi ce s-a cântat și în ce gamă',
        en: 'See what was sung, and in which key',
      },
      screens: [
        {
          screen: 'songs-sung',
          ro: 'Pagina Gamele cântărilor din Church Hub pe telefon, cu cele cinci cântări afișate azi și gama fiecăreia',
          en: 'Song keys in Church Hub on a phone, with the five songs shown today and the key of each',
        },
      ],
    },
  ]

  for (const locale of ['ro', 'en'] as const) {
    test(`the church day goes in order, each chapter on the devices it happens on (${locale})`, async ({
      browser,
    }) => {
      const { context, page } = await open(
        browser,
        { ...WINDOWS_X64, languages: [locale] },
        locale === 'ro' ? '/' : '/en/',
      )
      await expect(page.locator('[data-chapter]')).toHaveCount(
        CHURCH_DAY.length,
      )
      await expect(page.locator('[data-story]')).toHaveAttribute(
        'data-enhanced',
        '',
      )
      for (const [index, chapter] of CHURCH_DAY.entries()) {
        const item = page.locator(`#${chapter.id}`)
        await expect(item).toHaveAttribute('data-chapter', String(index))
        await expect(item.getByRole('heading')).toContainText(
          chapter.title[locale],
        )
        // Read: the chapter across the middle of the window lights up, and
        // the sticky room beside it shows its devices.
        await item.evaluate((element) => {
          const top = element.getBoundingClientRect().top
          window.scrollBy(0, top - window.innerHeight / 2 + 20)
        })
        await expect(item).toHaveAttribute('data-active', '')
        const figure = page.locator(`[data-chapter-figure="${index}"]`)
        await expect(figure).toHaveAttribute('data-active', '')
        await expect(
          page.locator('[data-chapter-figure][data-active]'),
        ).toHaveCount(1)
        // Screen readers meet each device's screen after its chapter, back
        // to front; the sticky copy beside the rail is for the eyes only.
        const described = item.getByRole('img')
        await expect(described).toHaveCount(chapter.screens.length)
        for (const [nth, screen] of chapter.screens.entries())
          await expect(described.nth(nth)).toHaveAccessibleName(screen[locale])
        await expect(figure.getByRole('img')).toHaveCount(0)
        // The church's screen shows what the app projects.
        if (chapter.projected)
          await expect(figure.locator('.projection-screen')).toContainText(
            chapter.projected,
          )
        for (const { screen, ...alt } of chapter.screens) {
          if (!screen) continue
          const shot = figure.locator(`img[alt="${alt[locale]}"]`)
          await expect(shot).toHaveAttribute(
            'src',
            new RegExp(
              `/screenshots/${locale}/${screen}-light-\\d+-[0-9a-f]{10}\\.webp$`,
            ),
          )
          await expect
            .poll(() =>
              shot.evaluate((img: HTMLImageElement) => img.naturalWidth),
            )
            .toBeGreaterThan(0)
        }
      }
      await context.close()
    })
  }

  test('without its script, each chapter of the day keeps its own room', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1440, height: 900 },
    })
    const page = await context.newPage()
    await page.goto(`${landing.url}/`)
    const day = page.locator('[data-story]')
    await expect(day).not.toHaveAttribute('data-enhanced')
    // No sticky room left on the first chapter beside all nine.
    await expect(day.locator('[data-chapter-figure="0"]')).toBeHidden()
    const rooms = day.locator('[data-chapter] .story-room')
    await expect(rooms).toHaveCount(9)
    for (const room of await rooms.all()) {
      await room.scrollIntoViewIfNeeded()
      expect((await room.boundingBox())?.width).toBeGreaterThan(600)
    }
    await context.close()
  })

  test('the features the day leaves out are a spec sheet of names and lines', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, WINDOWS_X64)
    const more = page.locator('section[aria-labelledby="more-title"]')
    await expect(more.locator('dt')).toHaveText([
      'Import de cântări',
      'Tipărește și distribuie',
      'Clicker de prezentare',
      'Muzică de fundal',
      'Imagini și videoclipuri',
      'Church Hub Cloud',
    ])
    await expect(more.locator('dd')).toHaveCount(6)
    // Told by the day already: not repeated here.
    await expect(more).not.toContainText('Traducere live')
    await expect(more.locator('svg')).toHaveCount(0)
    await context.close()
  })

  test('screenshots are real, described, sized, lazy below the fold, in both themes', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, WINDOWS_X64)
    // Described screenshots; a decorative backdrop (alt="") is not one.
    const images = page.locator('main img:not([alt=""])')
    expect(await images.count()).toBeGreaterThanOrEqual(6)
    for (const image of await images.all()) {
      await expect(image).toHaveAttribute('alt', /^(?=.*Church Hub).{20,}$/)
      await expect(image).toHaveAttribute('width', /^\d+$/)
      await expect(image).toHaveAttribute('height', /^\d+$/)
    }
    await expect(
      page.locator(
        'main picture:has(img:not([alt=""])) source[media="(prefers-color-scheme: dark)"]',
      ),
    ).toHaveCount(2 * (await images.count()))

    // The hero's first screen is fetched at once; the rest wait their turn.
    // (By its words: the tour's other steps are hidden from the tree.)
    const operator = page.locator('img[alt^="Pagina Cântări"]')
    await expect(operator).toHaveAttribute('loading', 'eager')
    await expect
      .poll(() =>
        operator.evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0)
    await expect(
      page.locator('main img[loading="lazy"]:not([alt=""])'),
    ).toHaveCount((await images.count()) - 1)

    const questions = page.locator('#questions')
    await questions.getByText('Merge fără internet?').click()
    await expect(questions.getByText('chiar și fără internet')).toBeVisible()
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
