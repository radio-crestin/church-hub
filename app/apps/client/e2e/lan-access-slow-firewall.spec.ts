import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { setRemoteAccess } from './helpers/set-remote-access'

/**
 * On a slow Windows PC, PowerShell takes many seconds to read the firewall's
 * rules (the server gives it 15). The window that shares a link waits for
 * that answer once, and gives the warning with it; the code and the links
 * themselves never wait for it. Cut off on the way, the window stayed empty
 * for 40 seconds or more, then showed the link as if phones could open it,
 * and the church network's own code never came.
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

test('a firewall that is slow to read still warns that phones are kept out, at the first try, and holds up no code or link', async ({
  browser,
}) => {
  const api = await server.adminRequest()
  // With access from anywhere off, the church network's code is the only one.
  await setRemoteAccess(api, false)
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  let asked = 0
  let firewallRead = false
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
      await expect(page.getByTestId('pairing-qr')).toHaveAttribute(
        'data-url',
        /\/open-link#t=cod_/,
      )
      expect(asked).toBe(1)
    }),
    test.step('turning the network on for one more link', async () => {
      const res = await api.post('/api/network/lan-access')
      firewallRead = true
      expect((await res.json()).data).toMatchObject({ on: true, blocked: true })
    }),
    test.step('a link for one device, on the church network', async () => {
      const [user] = (await (await api.get('/api/users')).json()).data
      const link = await api.post('/api/access-links', {
        data: { userId: user.id, networkOnly: true },
      })
      expect(link.ok(), await link.text()).toBe(true)
      expect(firewallRead).toBe(false)
    }),
  ])

  await context.close()
  await api.dispose()
})
