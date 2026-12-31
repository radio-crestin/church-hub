import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { LandingServer } from './helpers/landing-page'
import { LANDING_RELEASES_FILE } from '../scripts/test-run/e2eBuilds'

/**
 * The public landing page (app/apps/landing), built against saved releases
 * (fixtures/landing-releases.json) and served as static files with
 * production's security headers. GitHub and the live hub are never called:
 * they answer from the test or not at all.
 */

const RELEASES = 'https://hub.radiocrestin.ro/cdn/releases'
const download = (tag: string, file: string) => `${RELEASES}/${tag}/${file}`

const CHROME_VERSION = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0'
const AGENTS = {
  windowsChrome: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME_VERSION} Safari/537.36`,
  macChrome: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME_VERSION} Safari/537.36`,
  linuxFirefox:
    'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
}

/** What Chromium's client hints say; null: a browser without them (Safari, Firefox). */
type ClientHints = { platform: string; architecture: 'x86' | 'arm' } | null

interface Visitor {
  userAgent: string
  hints: ClientHints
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
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    })
    await context.addInitScript((hints) => {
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
        get: () => ['ro-RO'],
      })
    }, visitor.hints)
    // No web app behind this landing (landing-demo.spec.ts has one): the
    // demo a wide screen preloads answers nothing.
    await context.route(/\/demo(\/screen)?(\?.*)?$/, (route) =>
      route.fulfill({ status: 204 }),
    )
    // Neither reachable: the page keeps the releases it was built with.
    for (const host of ['api.github.com', 'hub.radiocrestin.ro']) {
      await context.route(`https://${host}/**`, (route) => route.abort())
    }
    return context
  }

  async function open(
    browser: Browser,
    visitor: Visitor,
  ): Promise<{ context: BrowserContext; page: Page }> {
    const context = await newVisitor(browser, visitor)
    const page = await context.newPage()
    await page.goto(landing.url)
    return { context, page }
  }

  const hero = (page: Page) => page.locator('#hero-title + * [data-cta]')
  const heroLink = (page: Page) => hero(page).locator('[data-cta-link]')
  const heroLabel = (page: Page) => hero(page).locator('[data-cta-label]')

  /** Opens the arrow beside the download: the systems its menu shows, with their links. */
  async function openMenu(page: Page) {
    await hero(page).locator('[data-cta-menu-button]').click()
    const menu = hero(page).getByRole('menu')
    await expect(menu).toBeVisible()
    return menu
      .getByRole('menuitem')
      .evaluateAll((items) =>
        items.map((item) => [
          (item as HTMLElement).dataset.ctaMenuItem,
          (item as HTMLAnchorElement).href,
        ]),
      )
  }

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
      // GitHub's API and the hub answer, as they do for a visitor.
      await context.route('https://api.github.com/**', (route) =>
        route.fulfill({ json: {} }),
      )
      await context.route(`${RELEASES}/**`, (route) =>
        route.fulfill({ path: LANDING_RELEASES_FILE }),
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
        href: download('v0.1.129', 'church-hub-linux-x64-v-0.1.129.AppImage'),
        meta: 'Versiunea 0.1.129 · 91 MB · .AppImage · versiune de test',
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

  test('a version published after the build is offered at once, never one for testing in its place, and no link leads to a GitHub release', async ({
    browser,
  }) => {
    const context = await newVisitor(browser, WINDOWS_X64)
    const file = (tag: string, name: string) => ({
      name: `church-hub-${name.replace('{v}', tag.slice(1))}`,
      size: 60_000_000,
    })
    const release = (tag: string, prerelease: boolean, names: string[]) => ({
      tag,
      prerelease,
      publishedAt: '2026-03-12T10:00:00Z',
      files: names.map((name) => file(tag, name)),
    })
    await context.route(`${RELEASES}/index.json`, (route) =>
      route.fulfill({
        json: {
          latest: 'v9.9.3',
          releases: [
            release('v9.9.4', true, [
              'windows-x64-v-{v}.exe',
              'linux-x64-v-{v}.AppImage',
            ]),
            release('v9.9.3', false, [
              'windows-x64-v-{v}.exe',
              'macos-arm64-v-{v}.dmg',
            ]),
            release('v9.9.1', false, ['linux-x64-v-{v}.AppImage']),
          ],
        },
      }),
    )
    const page = await context.newPage()
    await page.goto(landing.url)
    await expect(heroLink(page)).toHaveAttribute(
      'href',
      download('v9.9.3', 'church-hub-windows-x64-v-9.9.3.exe'),
    )
    await expect(hero(page).locator('[data-cta-meta]')).toHaveText(
      'Versiunea 9.9.3 · 60 MB · .exe',
    )
    // The newest version has no Linux build: the one before it, not the test one.
    await expect(page.locator('[data-download="linux-x64"]')).toHaveAttribute(
      'href',
      download('v9.9.1', 'church-hub-linux-x64-v-9.9.1.AppImage'),
    )
    // No version the hub keeps has one for an Intel Mac any more.
    await expect(page.locator('[data-platform="macos-x64"]')).toBeHidden()
    expect(await openMenu(page)).toEqual([
      ['macos-arm64', download('v9.9.3', 'church-hub-macos-arm64-v-9.9.3.dmg')],
      ['windows-x64', download('v9.9.3', 'church-hub-windows-x64-v-9.9.3.exe')],
      [
        'linux-x64',
        download('v9.9.1', 'church-hub-linux-x64-v-9.9.1.AppImage'),
      ],
    ])
    const links = await page
      .locator('a')
      .evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))
    expect(
      links.filter((href) => /github\.com\/.*\/releases/.test(href)),
    ).toEqual([])
    await context.close()
  })

  test('Linux is offered only a version whose full tests passed, and with none the page says so', async ({
    browser,
  }) => {
    const context = await newVisitor(browser, {
      userAgent: AGENTS.linuxFirefox,
      hints: null,
    })
    const release = (
      version: string,
      prerelease: boolean,
      platforms: string[],
    ) => ({
      tag: `v${version}`,
      prerelease,
      publishedAt: '2026-03-12T10:00:00Z',
      files: platforms.map((platform) => ({
        name: `church-hub-${platform.replace('.', `-v-${version}.`)}`,
        size: 60_000_000,
      })),
    })
    const linux = ['linux-x64.AppImage', 'windows-x64.exe']
    const stable = release('0.1.102', false, ['windows-x64.exe'])
    let hub = {}
    await context.route(`${RELEASES}/index.json`, (route) =>
      route.fulfill({ json: hub }),
    )
    const page = await context.newPage()
    const button = page.locator('[data-cta-link]')
    const meta = page.locator('[data-cta-meta]')
    const row = page.locator('[data-platform="linux-x64"]')
    const inMenu = page.locator(
      '[data-cta-menu-item="linux-x64"] [data-cta-menu-version]',
    )

    /** Every place that offers Linux gives this version, and says when it is a test one. */
    async function expectOffered(version: string, mark: string) {
      const file = download(
        `v${version}`,
        `church-hub-linux-x64-v-${version}.AppImage`,
      )
      for (const link of await button.all()) {
        await expect(link).toHaveAttribute('href', file)
      }
      const line = `Versiunea ${version} · 60 MB · .AppImage${mark}`
      await expect(meta).toHaveText([line, line])
      await expect(row.locator('[data-download]')).toHaveAttribute('href', file)
      const item = `v${version} · 60 MB${mark}`
      await expect(row.locator('[data-download-version]')).toHaveText(item)
      await expect(inMenu).toHaveText([item, item])
      await expect(page.getByText('chmod +x')).toBeVisible()
      await expect(
        page.getByText('Momentan nu avem o versiune pentru Linux'),
      ).toBeHidden()
    }

    /** No place gives a Linux file, and the buttons and the list say there is none. */
    async function expectNone(sentence: string) {
      await expect(
        page.getByText(sentence).filter({ visible: true }),
      ).toHaveCount(3)
      await expect(row).toBeHidden()
      // Nor do they call it free for Linux beside that.
      await expect(meta).toHaveText(['', ''])
      for (const link of await button.all()) {
        await expect(link).toHaveAttribute('href', '#download')
      }
      expect((await openMenu(page)).map(([system]) => system)).toEqual([
        'windows-x64',
      ])
      await expect(
        page.locator('a[href*="linux"]').filter({ visible: true }),
      ).toHaveCount(0)
      await expect(
        page.getByText('chmod +x').filter({ visible: true }),
      ).toHaveCount(0)
    }

    await test.step('up to v0.1.129, a pre-release passed them before it came out', async () => {
      hub = {
        latest: 'v0.1.102',
        releases: [release('0.1.127', true, linux), stable],
      }
      await page.goto(landing.url)
      await expectOffered('0.1.127', ' · versiune de test')
    })

    // The page is built with v0.1.129's file: it takes that back too.
    for (const version of ['0.1.130', '0.2.0', '1.0.0']) {
      await test.step(`v${version}, a pre-release, may still fail them`, async () => {
        hub = {
          latest: 'v0.1.102',
          releases: [
            release(version, true, linux),
            release('0.1.129', true, []),
            stable,
          ],
        }
        await page.reload()
        await expectNone(
          'Momentan nu avem o versiune pentru Linux. O oferim abia după ce trece toate testele.',
        )
      })
    }

    await test.step('in English too', async () => {
      await context.addInitScript(() =>
        localStorage.setItem('church-hub-landing-locale', 'en'),
      )
      await page.goto(`${landing.url}/en/`)
      await expectNone(
        'There’s no Linux version to download right now. We offer one only after it passes all our tests.',
      )
      await context.addInitScript(() =>
        localStorage.setItem('church-hub-landing-locale', 'ro'),
      )
    })

    await test.step('offered to everyone, it passed them: the page gives it with no new build', async () => {
      hub = {
        latest: 'v0.1.130',
        releases: [release('0.1.130', false, linux), stable],
      }
      await page.goto(landing.url)
      await expectOffered('0.1.130', '')
    })
    await context.close()
  })

  test("with the hub's list of versions out of reach, at the build and now, the menu offers every system", async ({
    browser,
  }) => {
    const unlisted = new LandingServer(undefined, 'landing-no-releases')
    await unlisted.start()
    try {
      const context = await newVisitor(browser, WINDOWS_X64)
      await context.route(`${RELEASES}/index.json`, (route) =>
        route.fulfill({ status: 404 }),
      )
      const page = await context.newPage()
      const asked = page.waitForResponse(`${RELEASES}/index.json`)
      await page.goto(unlisted.url)
      await asked
      // The hub's fixed addresses for the newest installers.
      expect(await openMenu(page)).toEqual([
        ['macos-arm64', download('latest', 'church-hub-macos-arm64.dmg')],
        ['macos-x64', download('latest', 'church-hub-macos-x64.dmg')],
        ['windows-x64', download('latest', 'church-hub-windows-x64.exe')],
        ['linux-x64', download('latest', 'church-hub-linux-x64.AppImage')],
      ])
      await expect(
        hero(page).getByText('versiune de test').filter({ visible: true }),
      ).toHaveCount(0)
      await context.close()
    } finally {
      await unlisted.stop()
    }
  })
})
