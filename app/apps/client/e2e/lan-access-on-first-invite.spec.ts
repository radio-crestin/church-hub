import { readFileSync } from 'node:fs'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { LAN_HOST } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'

/**
 * The operating system's "find devices on your local network" question
 * (macOS's Local Network permission, Windows' firewall prompt) comes with the
 * first link for another device on the church network, never at launch
 * (T-286). A new install listens on localhost only; its LAN stand-in port
 * (the suite's way to be reached "from the network", e2e/helpers/
 * lan-address.ts) plays the computer's network address.
 */

const server = new ExtraServer(600, { lanAccess: false })
let api: APIRequestContext
let lanUrl = ''

/** Whether a device on the church network gets an answer from the computer. */
const reachableOnLan = () =>
  rawRequest(lanUrl, '/api/auth/local-users').then(
    (res) => res.status > 0,
    () => false,
  )

const lanAccessOnRecord = () =>
  (JSON.parse(readFileSync(server.lanAccessFile, 'utf8')) as { on: boolean }).on

async function openDesktop(
  browser: Browser,
  language: 'en' | 'ro' = 'en',
): Promise<Page> {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  await setAppLanguage(page, language)
  return page
}

test.describe
  .serial('LAN access comes with the first invite', () => {
    test.beforeAll(async () => {
      lanUrl = `http://${LAN_HOST}:${await freePort()}`
      await server.start({
        CHURCH_HUB_TEST_LAN_PORT: new URL(lanUrl).port,
      })
      api = await server.adminRequest()
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
    })

    test('a new install stays on localhost until its first invite, which explains and turns the network on; later invites ask nothing', async ({
      browser,
    }) => {
      await test.step('a new install listens on localhost only', async () => {
        expect(lanAccessOnRecord()).toBe(false)
        const status = await api.get('/api/network/lan-access')
        expect((await status.json()).data).toMatchObject({
          on: false,
          blocked: false,
        })
        expect(await reachableOnLan()).toBe(false)
      })

      const desktop = await openDesktop(browser)
      await test.step('the first phone invite says why before the QR code, and the network is let in on Allow', async () => {
        await desktop.goto('/settings/phones')
        const off = desktop.getByTestId('lan-access-off')
        await expect(off).toContainText(
          'your computer will ask to let Church Hub find devices on your local network',
        )
        await expect(desktop.getByTestId('pairing-qr')).toHaveCount(0)
        expect(await reachableOnLan()).toBe(false)

        await desktop.getByTestId('lan-access-allow').click()
        await expect(desktop.getByTestId('pairing-qr')).toBeVisible()
        await expect(off).toHaveCount(0)
        await expect.poll(reachableOnLan).toBe(true)
        expect(lanAccessOnRecord()).toBe(true)
      })

      await test.step('a second invite shows its link straight away, asking nothing', async () => {
        const users = (await (await api.get('/api/users')).json()).data as {
          id: number
        }[]
        const link = await api.post('/api/access-links', {
          data: { userId: users[0]?.id, networkOnly: true },
        })
        expect(link.ok()).toBe(true)
        await desktop.goto('/settings/phones')
        await expect(desktop.getByTestId('pairing-qr')).toBeVisible()
        await expect(desktop.getByTestId('lan-access-off')).toHaveCount(0)
        await expect(desktop.getByTestId('lan-access-blocked')).toHaveCount(0)
        expect(await reachableOnLan()).toBe(true)
      })
      await desktop.context().close()

      await test.step('it stays on after a restart', async () => {
        await server.stop()
        await server.start({ CHURCH_HUB_TEST_LAN_PORT: new URL(lanUrl).port })
        await api.dispose()
        api = await server.adminRequest()
        expect(await reachableOnLan()).toBe(true)
        const status = await api.get('/api/network/lan-access')
        expect((await status.json()).data.on).toBe(true)
      })
    })

    test('when the operating system keeps the network out, the invite says so and how to allow it', async ({
      browser,
    }) => {
      const desktop = await openDesktop(browser)
      // The OS's refusal, as the server reads it on that OS (simulated).
      const refused = (platform: string) =>
        desktop.route('**/api/network/lan-access', (route) =>
          route.fulfill({
            json: { data: { on: true, blocked: true, platform } },
          }),
        )

      await test.step('on a Mac: System Settings › Privacy & Security › Local Network', async () => {
        await refused('darwin')
        await desktop.goto('/settings/phones')
        const blocked = desktop.getByTestId('lan-access-blocked')
        await expect(blocked).toContainText(
          "Phones on the Wi-Fi can't reach this computer",
        )
        await expect(blocked).toContainText(
          'System Settings › Privacy & Security › Local Network',
        )
        // The code still shows, for once it is allowed.
        await expect(desktop.getByTestId('pairing-qr')).toBeVisible()
      })

      await test.step('on Windows: the firewall', async () => {
        await desktop.unroute('**/api/network/lan-access')
        await refused('win32')
        await desktop.reload()
        await expect(desktop.getByTestId('lan-access-blocked')).toContainText(
          'Allow an app through firewall',
        )
      })
      await desktop.context().close()
    })

    /** What the page says of phones getting in, in each language. */
    const SAID = {
      en: {
        blocked: {
          title: "Phones on the Wi-Fi can't reach this computer",
          windows: 'Allow an app through firewall',
          publicToo:
            'tick Private, then come back here. If this message stays, tick Public too',
          oldName: 'look for “Bun”',
        },
        unknown: {
          publicToo: "tick Private, and if it still can't, Public too",
          win32: "can't tell whether Windows Firewall lets phones in",
          darwin: "can't tell yet whether this Mac lets phones in",
        },
      },
      ro: {
        blocked: {
          title:
            'Telefoanele din rețeaua Wi-Fi nu pot ajunge la acest calculator',
          windows: 'Permiteți o aplicație prin paravanul de protecție',
          publicToo:
            'bifează Privat, apoi revino aici. Dacă mesajul rămâne, bifează și Public',
          oldName: 'caută „Bun”',
        },
        unknown: {
          publicToo: 'bifează Privat, iar dacă tot nu merge, și Public',
          win32:
            'nu poate afla dacă paravanul de protecție Windows lasă telefoanele',
          darwin: 'nu știe încă dacă acest Mac lasă telefoanele',
        },
      },
    }

    for (const language of ['en', 'ro'] as const) {
      test(`the page tells blocked, not blocked and "can't tell" apart, on Windows and on a Mac (${language})`, async ({
        browser,
      }) => {
        const said = SAID[language]
        const desktop = await openDesktop(browser, language)
        const code = desktop.getByTestId('pairing-qr')
        const blocked = desktop.getByTestId('lan-access-blocked')
        const unknown = desktop.getByTestId('lan-access-unknown')
        // What the server reads on that OS (simulated).
        let status: object = {}
        await desktop.route('**/api/network/lan-access', (route) =>
          route.fulfill({ json: { data: status } }),
        )

        await test.step('Allow, while Windows is still asking: the code, and what to check, never that phones get in', async () => {
          status = { on: false, blocked: false, platform: 'win32' }
          await desktop.goto('/settings/phones')
          await expect(desktop.getByTestId('lan-access-off')).toBeVisible()
          status = { on: true, blocked: null, platform: 'win32' }
          await desktop.getByTestId('lan-access-allow').click()
          await expect(code).toBeVisible()
          await expect(unknown).toContainText(said.unknown.win32)
          await expect(unknown).toContainText(said.unknown.publicToo)
          await expect(blocked).toHaveCount(0)
        })

        await test.step('Windows’ question refused: read again on coming back, it says so and how to allow it', async () => {
          status = { on: true, blocked: true, platform: 'win32' }
          await desktop.evaluate(() => window.dispatchEvent(new Event('focus')))
          await expect(blocked).toContainText(said.blocked.title)
          await expect(blocked).toContainText(said.blocked.windows)
          // Allowed on private networks only, a public one stays blocked.
          await expect(blocked).toContainText(said.blocked.publicToo)
          await expect(blocked).toContainText(said.blocked.oldName)
          await expect(unknown).toHaveCount(0)
          await expect(code).toBeVisible()
        })

        await test.step('allowed since: the code alone', async () => {
          status = { on: true, blocked: false, platform: 'win32' }
          await desktop.evaluate(() => window.dispatchEvent(new Event('focus')))
          await expect(blocked).toHaveCount(0)
          await expect(unknown).toHaveCount(0)
          await expect(code).toBeVisible()
        })

        await test.step('on a Mac that can’t tell: its own settings, not Windows’', async () => {
          status = { on: true, blocked: null, platform: 'darwin' }
          await desktop.reload()
          await expect(unknown).toContainText(said.unknown.darwin)
          await expect(unknown).not.toContainText('Windows')
          await expect(code).toBeVisible()
        })
        await desktop.context().close()
      })
    }
  })
