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
    // GitHub's API unreachable: the page keeps the releases it was built with.
    await context.route('https://api.github.com/**', (route) => route.abort())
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
})
