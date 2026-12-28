import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openPhoneApp, refusedCommands } from './helpers/paired-phone'
import {
  inAppPage,
  readSidebar,
  withPage,
  writeSidebar,
} from './helpers/sidebar-setting'

/**
 * The church's added websites in the phone app (T-397). The desktop app lays
 * a webview over its window for them; the phone app can't, so it used to show
 * the shell's "create_child_webview not allowed". WhatsApp Web, made for a
 * computer, is left out of the phone; any other site opens inside the app, or
 * in the phone's browser when the site refuses frames or is not encrypted.
 */

const NOWHERE = { relay: 'http://relay.invalid', room: 'no-room' }
const WHATSAPP = 'custom_e2e_whatsapp'
const CALENDAR = 'custom_e2e_calendar'
const DENIES = 'custom_e2e_denies'
const OWN_SITES = 'custom_e2e_own_sites'
const UNENCRYPTED = 'custom_e2e_unencrypted'

/** The Calendar page opens by itself in its own window on the computer. */
const calendar = inAppPage(
  CALENDAR,
  'Calendar',
  'https://calendar.example.com/',
)
calendar.settings.nativeWindow = {
  openInNativeWindow: true,
  autoOpenOnStartup: true,
  forceNativeWindow: true,
}
const PAGES = [
  inAppPage(WHATSAPP, 'WhatsApp', 'https://web.whatsapp.com/'),
  calendar,
  inAppPage(DENIES, 'Denies frames', 'https://denies.example.com/'),
  inAppPage(OWN_SITES, 'Own sites only', 'https://own.example.com/'),
  inAppPage(UNENCRYPTED, 'Unencrypted', 'http://plain.example.com/'),
].map((page, index) => ({ ...page, order: 90 + index }))

const SITE_HEADERS: Record<string, Record<string, string>> = {
  'calendar.example.com': {},
  'denies.example.com': { 'x-frame-options': 'DENY' },
  // A newer rule, which replaces the older one.
  'own.example.com': {
    'content-security-policy':
      "default-src *; frame-ancestors 'self' https://own.example.com",
    'x-frame-options': 'ALLOWALL',
  },
}

/** The websites; `online` false: the phone has no way to them. */
async function serveSites(phone: BrowserContext, online: () => boolean) {
  await phone.route('*://*.example.com/**', (route) => {
    if (!online()) return route.abort('internetdisconnected')
    const { hostname } = new URL(route.request().url())
    return route.fulfill({
      contentType: 'text/html',
      body: `<h1>The site of ${hostname}</h1>`,
      headers: {
        ...SITE_HEADERS[hostname],
        // The phone's HTTP client, played with the page's own fetch.
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-expose-headers': '*',
      },
    })
  })
}

/** Records what the phone app opens in the phone's browser. */
async function watchPhoneBrowser(app: Page) {
  const opened: string[] = []
  await app.exposeFunction('__openedInBrowser', (url: string) => {
    opened.push(url)
  })
  await app.addInitScript(() => {
    const { __openedInBrowser: openUrl } = window as unknown as {
      __openedInBrowser: (url: string) => Promise<void>
    }
    Object.assign(window, { __TAURI__: { opener: { openUrl } } })
  })
  return opened
}

/** The phone app of a user who may see `pages`, and the Control Room. */
async function openPhoneOf(
  page: Page,
  browser: Browser,
  computer: string,
  permissions: string[],
) {
  const created = await page.request.post('/api/users', {
    data: { name: `Phone pages ${Date.now()}`, permissions },
  })
  expect(created.ok()).toBe(true)
  const { token } = (await created.json()).data as { token: string }
  const { phone, app } = await openPhoneApp(
    browser,
    { pairing: { token, computer, pairing: NOWHERE } },
    computer,
  )
  await setAppLanguage(app, 'en')
  return { phone, app }
}

const mayView = (id: string) => `custom_page.${id}.view`

test.describe('Added websites in the phone app', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
    await writeSidebar(request, PAGES.reduce(withPage, original))
  })
  test.afterEach(({ request }) => writeSidebar(request, original))

  test('WhatsApp is left out; other sites open in the app or in the phone’s browser, and nothing the phone refuses is ever asked of it', async ({
    page,
    browser,
    baseURL,
  }) => {
    const { phone, app } = await openPhoneOf(page, browser, baseURL ?? '', [
      'control_room.view',
      ...PAGES.map(({ id }) => mayView(id)),
    ])
    let online = true
    await serveSites(phone, () => online)
    const opened = await watchPhoneBrowser(app)
    const frame = app.locator('iframe')
    const openPage = async (name: string) => {
      await app.getByTestId('phone-menu-button').click()
      await app.getByRole('link', { name, exact: true }).click()
    }
    const openInBrowser = app.getByRole('button', { name: 'Open in browser' })

    await test.step('the menu lists the websites without WhatsApp, which the computer keeps', async () => {
      await app.goto('/present')
      await app.getByTestId('phone-menu-button').click()
      await expect(
        app.getByRole('link', { name: 'Calendar', exact: true }),
      ).toBeVisible()
      await expect(app.getByRole('link', { name: 'WhatsApp' })).toHaveCount(0)
      await app.goto('/present')

      await page.goto('/present')
      await expect(
        page.getByRole('link', { name: 'WhatsApp', exact: true }),
      ).toBeVisible()
    })

    await test.step('a site that allows it opens inside the app, with a way to the phone’s browser', async () => {
      await openPage('Calendar')
      await expect(
        frame.contentFrame().getByText('The site of calendar.example.com'),
      ).toBeVisible()
      await openInBrowser.click()
      await expect
        .poll(() => opened.splice(0))
        .toEqual(['https://calendar.example.com/'])
    })

    for (const [name, url] of [
      ['Denies frames', 'https://denies.example.com/'],
      ['Own sites only', 'https://own.example.com/'],
      // The site allows it, but phones refuse http:// inside an app.
      ['Unencrypted', 'http://plain.example.com/'],
    ]) {
      await test.step(`${name}: a button opens it in the phone’s browser`, async () => {
        await openPage(name)
        await expect(
          app.getByTestId('custom-page-phone-browser'),
        ).toContainText(`${name} opens in your browser`)
        // The Calendar, left open before, stays loaded behind this page.
        await expect(frame.filter({ visible: true })).toHaveCount(0)
        await openInBrowser.click()
        await expect.poll(() => opened.splice(0)).toEqual([url])
      })
    }

    await test.step('a site out of reach says so, and opens on Try again', async () => {
      online = false
      await app.goto(`/custom-page/${CALENDAR}`)
      const notice = app.getByTestId('custom-page-unreachable')
      await expect(notice).toContainText('Couldn’t open Calendar')
      online = true
      await notice.getByRole('button', { name: 'Try again' }).click()
      await expect(
        frame.contentFrame().getByText('The site of calendar.example.com'),
      ).toBeVisible()
    })

    await test.step('WhatsApp’s address opens the start page', async () => {
      await app.goto(`/custom-page/${WHATSAPP}`)
      await expect(app).toHaveURL(/\/present$/)
      await expect(app.getByTestId('phone-menu-button')).toBeVisible()
      await expect(app.getByText('not allowed')).toHaveCount(0)
      expect(await refusedCommands(app)).toEqual([])
    })
    await phone.close()
  })

  test('someone who may only open websites starts on one the phone shows, never on WhatsApp', async ({
    page,
    browser,
    baseURL,
  }) => {
    const { phone, app } = await openPhoneOf(
      page,
      browser,
      baseURL ?? '',
      [WHATSAPP, CALENDAR].map(mayView),
    )
    await serveSites(phone, () => true)
    await app.goto(`/custom-page/${WHATSAPP}`)
    await expect(app).toHaveURL(new RegExp(`/custom-page/${CALENDAR}$`))
    await expect(
      app
        .locator('iframe')
        .contentFrame()
        .getByText('The site of calendar.example.com'),
    ).toBeVisible()
    await phone.close()
  })
})
