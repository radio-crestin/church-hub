import { type Browser, expect, type Page, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { waitForApp } from './helpers/web-app'
import { showWebAppIn } from './helpers/web-sign-in'

/**
 * The web app's Install row (sidebar foot, under More on a phone) opens a
 * dialog with two choices: the desktop app first, recommended, pointing at
 * the installer for the visitor's system (the landing page's pick, from
 * GitHub's latest release, stood in for); then the web app, through the
 * browser's own install prompt or, on an iPhone, Safari's Add to Home
 * Screen steps. A phone gets no desktop app (the store apps aren't public
 * yet), only where it goes, and the installed web app no Install row.
 */

const RELEASES = 'https://github.com/radio-crestin/church-hub/releases'
const download = (file: string) => `${RELEASES}/download/v9.9.3/${file}`
const LATEST_RELEASE = {
  tag_name: 'v9.9.3',
  draft: false,
  prerelease: false,
  published_at: '2026-04-01T09:00:00Z',
  html_url: `${RELEASES}/tag/v9.9.3`,
  assets: [
    ['macos-arm64', 'dmg', 61_000_000],
    ['macos-x64', 'dmg', 63_000_000],
    ['windows-x64', 'exe', 53_000_000],
    ['linux-x64', 'AppImage', 98_000_000],
  ].map(([platform, format, size]) => {
    const name = `church-hub-${platform}-v-9.9.3.${format}`
    return { name, browser_download_url: download(name), size }
  }),
}

const AGENTS = {
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
}

const publicApp = new PublicAppServer()

interface Visitor {
  userAgent: string
  /** Chromium's client hints; null: none (Safari). */
  hints: { platform: string; architecture: 'x86' | 'arm' } | null
  phone?: boolean
  /** iOS Safari's flag of a page opened from the home screen. */
  standalone?: boolean
}

async function openAs(browser: Browser, visitor: Visitor): Promise<Page> {
  const context = await browser.newContext({
    userAgent: visitor.userAgent,
    viewport: visitor.phone
      ? { width: 360, height: 780 }
      : { width: 1280, height: 860 },
    hasTouch: visitor.phone,
    isMobile: visitor.phone,
    // GitHub's answer comes from the route below, never through a worker.
    serviceWorkers: 'block',
  })
  await context.addInitScript(({ hints, standalone }) => {
    const userAgentData = hints && {
      platform: hints.platform,
      mobile: false,
      brands: [],
      getHighEntropyValues: async () => ({ ...hints, bitness: '64' }),
    }
    Object.defineProperty(Navigator.prototype, 'userAgentData', {
      get: () => userAgentData ?? undefined,
    })
    if (standalone) {
      Object.defineProperty(Navigator.prototype, 'standalone', {
        get: () => true,
      })
    }
  }, visitor)
  await context.route('https://api.github.com/**', (route) =>
    route.request().url().endsWith('/releases/latest')
      ? route.fulfill({ json: LATEST_RELEASE })
      : route.abort(),
  )
  const page = await context.newPage()
  await page.goto(publicApp.url)
  await waitForApp(page)
  await expect(page.getByTestId('church-menu')).toBeAttached()
  return page
}

/** Chromium's install offer, as the browser fires it: counts its prompts. */
async function offerInstall(page: Page) {
  await page.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true })
    const counted = window as Window & { installPrompts?: number }
    Object.assign(offer, {
      prompt: async () => {
        counted.installPrompts = (counted.installPrompts ?? 0) + 1
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    window.dispatchEvent(offer)
  })
}

const choiceIds = (page: Page) =>
  page
    .getByTestId('install-dialog')
    .locator('[data-testid^="install-choice-"]')
    .evaluateAll((sections) =>
      sections.map((section) => section.getAttribute('data-testid')),
    )

test.describe
  .serial('The web app’s Install dialog', () => {
    test.beforeAll(async () => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('on Windows: the desktop app first, recommended, with its installer; then the web app through the browser’s prompt', async ({
      browser,
    }) => {
      test.setTimeout(240_000)
      const page = await openAs(browser, {
        userAgent: AGENTS.windowsChrome,
        hints: { platform: 'Windows', architecture: 'x86' },
      })
      await showWebAppIn(page, 'en')
      await offerInstall(page)

      await page.getByTestId('install-app').click()
      const dialog = page.getByTestId('install-dialog')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(
        'Install Church Hub',
      )
      expect(await choiceIds(page)).toEqual([
        'install-choice-native',
        'install-choice-web',
      ])

      const native = dialog.getByTestId('install-choice-native')
      await expect(native.getByTestId('install-recommended')).toHaveText(
        'Recommended',
      )
      const installer = native.getByTestId('install-native-download')
      await expect(installer).toHaveText('Download for Windows (64‑bit)')
      await expect(installer).toHaveAttribute(
        'href',
        download('church-hub-windows-x64-v-9.9.3.exe'),
      )
      await expect(native.getByTestId('install-native-meta')).toHaveText(
        'Version 9.9.3 · 53 MB · .exe',
      )
      await expect(
        native.getByTestId('install-native-other-systems'),
      ).toHaveAttribute('href', '/en/#download')

      // The web app: the dialog steps aside for the browser's prompt, which
      // shows once; the offer is then spent.
      await dialog.getByTestId('install-web-prompt').click()
      await expect(dialog).toBeHidden()
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as Window & { installPrompts?: number }).installPrompts,
          ),
        )
        .toBe(1)
      await page.getByTestId('install-app').click()
      await expect(dialog).toBeVisible()
      expect(await choiceIds(page)).toEqual(['install-choice-native'])

      await dialog.getByTestId('install-dialog-close').click()
      await expect(dialog).toBeHidden()
      await page.context().close()
    })

    test('on an iPhone, 360px wide: the web app alone, with Safari’s Add to Home Screen steps', async ({
      browser,
    }) => {
      test.setTimeout(240_000)
      // A guest's app is in Romanian.
      const page = await openAs(browser, {
        userAgent: AGENTS.iphone,
        hints: null,
        phone: true,
      })
      await page.getByTestId('mobile-tab-more').click()
      await page.getByTestId('install-app').click()

      const dialog = page.getByTestId('install-dialog')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(
        'Instalează Church Hub',
      )
      expect(await choiceIds(page)).toEqual(['install-choice-web'])
      await expect(dialog.getByTestId('install-web-steps')).toHaveText(
        'Apasă Partajează, apoi „Adaugă pe ecranul principal”.',
      )
      await expect(dialog.getByTestId('install-web-prompt')).toHaveCount(0)
      // The desktop app is for the church computer: the phone is told so.
      await expect(dialog.getByTestId('install-phone-note')).toHaveText(
        'Deschide pagina pe calculatorul bisericii ca să descarci și să instalezi Church Hub.',
      )

      // A bottom sheet: the phone's whole width, at its bottom edge.
      const box = await dialog.boundingBox()
      expect(box?.x).toBe(0)
      expect(box?.width).toBe(360)
      expect(box && Math.round(box.y + box.height)).toBe(780)
      await page.context().close()
    })

    test('opened from the home screen, the web app has no Install row', async ({
      browser,
    }) => {
      test.setTimeout(240_000)
      const page = await openAs(browser, {
        userAgent: AGENTS.iphone,
        hints: null,
        phone: true,
        standalone: true,
      })
      await page.getByTestId('mobile-tab-more').click()
      await expect(page.getByTestId('church-menu')).toBeInViewport()
      await expect(page.getByTestId('install-app')).toHaveCount(0)
      await page.context().close()
    })

    test('the browser installs one app wherever it is installed from: the manifest’s id, opening /present', async ({
      browser,
    }) => {
      const context = await browser.newContext({ serviceWorkers: 'block' })
      const page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      const origin = new URL(publicApp.url).origin
      // A church's page, a page of its app, and the app's home: the same
      // app, as Chromium resolves the manifest each links.
      for (const path of ['/grace-church', '/grace-church/songs', '/present']) {
        await page.goto(`${publicApp.url}${path}`, { waitUntil: 'load' })
        const { url, errors, manifest } = await cdp.send('Page.getAppManifest')
        expect(url, path).toBe(`${origin}/site.webmanifest`)
        expect(errors, path).toEqual([])
        expect(manifest, path).toMatchObject({
          id: `${origin}/`,
          startUrl: `${origin}/present`,
          scope: `${origin}/`,
          display: 'kStandalone',
        })
      }
      await context.close()
    })
  })
