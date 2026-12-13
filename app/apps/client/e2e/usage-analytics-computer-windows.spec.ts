import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { pinShellServerPort } from './helpers/desktop-shell-port'
import { interceptPostHog } from './helpers/posthog-traffic'

/**
 * On the church computer the desktop app's windows share one answer, the
 * computer's, from its server: only the main window asks. A pop-out window
 * never asks and sends nothing before the computer's answer exists, then
 * reports under the computer's id once it is yes; a projection screen sends
 * nothing at all. Each window opens on a fresh context (no answer of its
 * own), the desktop shell stood in for by a `__TAURI_INTERNALS__` carrying
 * the window's label, and the server's answer by a stand-in
 * GET /api/analytics with the installation's switch on.
 */

type Cookies = Awaited<ReturnType<BrowserContext['storageState']>>['cookies']

interface ComputerAnswer {
  answer: 'accepted' | 'declined' | null
  deviceId: string | null
}

const NOT_ANSWERED: ComputerAnswer = { answer: null, deviceId: null }
const ACCEPTED: ComputerAnswer = {
  answer: 'accepted',
  deviceId: 'computer-device-1',
}

/** Long enough for anything PostHog would start to have gone. */
const SETTLE_MS = 4000

async function fakeDesktopWindow(page: Page, label: string) {
  await pinShellServerPort(page)
  await page.addInitScript((windowLabel) => {
    ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: windowLabel },
        currentWebview: { windowLabel, label: windowLabel },
      },
      transformCallback: () => 0,
      unregisterCallback: () => undefined,
      convertFileSrc: (path: string) => path,
      invoke: async (command: string, args?: { handler?: number }) => {
        if (command === 'get_server_config') {
          return { serverPort: Number(window.location.port) }
        }
        return command === 'plugin:event|listen' ? args?.handler : null
      },
    }
  }, label)
}

/** The computer's server, as this machine's windows hear it, the switch on. */
async function computerSays(page: Page, computer: ComputerAnswer) {
  await page.route('**/api/analytics', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: { data: { enabled: true, installId: 'install-1', computer } },
        })
      : route.fallback(),
  )
}

/** A window of the desktop app on a fresh context: signed in, nothing stored. */
async function openWindow(
  browser: Browser,
  cookies: Cookies,
  label: string,
  computer: ComputerAnswer,
) {
  const context = await browser.newContext({
    storageState: { cookies, origins: [] },
  })
  const page = await context.newPage()
  await fakeDesktopWindow(page, label)
  await computerSays(page, computer)
  const traffic = await interceptPostHog(page)
  return { context, page, traffic }
}

const prompt = (page: Page) => page.getByTestId('usage-data-prompt')

test.describe("The church computer's windows", () => {
  test('a pop-out window never asks and sends nothing before the computer answers', async ({
    browser,
    context,
  }) => {
    const { cookies } = await context.storageState()
    const popOut = await openWindow(browser, cookies, 'page-1', NOT_ANSWERED)
    const main = await openWindow(browser, cookies, 'main', NOT_ANSWERED)
    try {
      await main.page.goto('/settings/about')
      // The main window asks: the switch is on and nothing is answered yet.
      await expect(prompt(main.page)).toBeVisible()

      await popOut.page.goto('/settings/about')
      await expect(
        popOut.page.locator('a[href="/settings/privacy"]').first(),
      ).toBeVisible()
      await popOut.page.waitForTimeout(SETTLE_MS)
      await expect(prompt(popOut.page)).toHaveCount(0)
      expect(popOut.traffic.requests).toEqual([])
      expect(main.traffic.requests).toEqual([])
    } finally {
      await popOut.context.close()
      await main.context.close()
    }
  })

  test("once the computer said yes, a pop-out window reports under the computer's id", async ({
    browser,
    context,
  }) => {
    const { cookies } = await context.storageState()
    const popOut = await openWindow(browser, cookies, 'page-1', ACCEPTED)
    try {
      await popOut.page.goto('/settings/about')
      await expect
        .poll(() => popOut.traffic.events.map(({ event }) => event), {
          timeout: 20_000,
        })
        .toContain('app_started')
      await expect(prompt(popOut.page)).toHaveCount(0)
      for (const { properties } of popOut.traffic.events) {
        expect(properties.distinct_id).toBe(ACCEPTED.deviceId)
      }
    } finally {
      await popOut.context.close()
    }
  })

  test('a projection screen sends nothing, even once the computer said yes', async ({
    browser,
    context,
  }) => {
    const { cookies } = await context.storageState()
    const screen = await openWindow(browser, cookies, 'display-1', ACCEPTED)
    try {
      await screen.page.goto('/screen/1')
      await screen.page.waitForTimeout(SETTLE_MS)
      await expect(prompt(screen.page)).toHaveCount(0)
      expect(screen.traffic.requests).toEqual([])
    } finally {
      await screen.context.close()
    }
  })
})
