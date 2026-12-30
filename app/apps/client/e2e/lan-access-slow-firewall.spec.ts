import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'

/**
 * On a slow Windows PC, PowerShell takes many seconds to read the firewall's
 * rules (the server gives it 15). The window that shares a link waits for
 * that answer once, and gives the warning with it. Cut off on the way, it
 * stayed empty for 40 seconds or more, then showed the link as if phones
 * could open it.
 */

/** Longer than Bun leaves a silent request open (10 s), and than a page waits by default (15 s). */
const SLOW_FIREWALL_MS = 16_000

const server = new ExtraServer()

test.beforeAll(() =>
  server.start(
    { SLOW_FIREWALL_MS: String(SLOW_FIREWALL_MS) },
    {
      preload: fileURLToPath(
        new URL('./helpers/slow-firewall.preload.ts', import.meta.url),
      ),
    },
  ),
)

test.afterAll(() => server.dispose())

test('a firewall that is slow to read still warns that phones are kept out, at the first try', async ({
  browser,
}) => {
  const api = await server.adminRequest()
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  let asked = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/api/network/lan-access')) asked++
  })

  await Promise.all([
    test.step('the window that shares a link', async () => {
      await page.goto('/settings/phones')
      // The answer itself takes 16 s.
      await expect(page.getByTestId('lan-access-blocked')).toBeVisible({
        timeout: 40_000,
      })
      await expect(page.getByTestId('pairing-qr')).toBeVisible()
      expect(asked).toBe(1)
    }),
    test.step('turning the network on for one more link', async () => {
      const res = await api.post('/api/network/lan-access')
      expect((await res.json()).data).toMatchObject({ on: true, blocked: true })
    }),
  ])

  await context.close()
  await api.dispose()
})
