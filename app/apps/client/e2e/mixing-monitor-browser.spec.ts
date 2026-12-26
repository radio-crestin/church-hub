import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  expectHeard,
  expectNothingHeard,
  measureSpeakers,
} from './helpers/heard-sound'
import { LAN_HOST, lanBaseUrl } from './helpers/lan-address'
import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Monitor audio in a browser on another device (CH-425): at the computer's
 * plain http address, where browsers give a page no AudioWorklet, the mix is
 * really heard (what reaches the speakers is measured), left and joined
 * again. When nothing is heard, the page says why: the browser holds the
 * sound back, or the mix is silent.
 */

test.describe.configure({ mode: 'serial' })

const STREAM = '**/api/mixing/monitor/stream**'

const tool = (
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
) => request.post(`/api/mixing/tools/${name}`, { data: input })

async function listenToMain(page: Page) {
  await page.getByTestId('monitor-listen-main').click()
  await expect(page.getByTestId('monitor-now-label')).toHaveText('Main L/R')
}

test.describe('Mixing: Monitor audio in a browser', () => {
  let userId = 0

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    await tool(request, 'osc_set_parameter', {
      params: ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
      })),
    })
    await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
    userId = await createUser(request, ['mixing.view'])
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/users/${userId}`)
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    await request.post('/api/mixing/disconnect')
  })

  test("another device hears it at the computer's network address: joined, left, joined again", async ({
    browser,
    baseURL,
  }) => {
    const token = await loginToken(baseURL as string, userId)
    const device = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    await device.addCookies([
      { name: 'user_auth', value: token, domain: LAN_HOST, path: '/' },
    ])
    const page = await device.newPage()
    await setAppLanguage(page, 'en')
    await measureSpeakers(page)
    await page.goto(`${lanBaseUrl()}/mixing/monitor`)
    // A plain http address: the browser gives the page no AudioWorklet.
    expect(
      await page.evaluate(() => 'audioWorklet' in AudioContext.prototype),
    ).toBe(false)

    for (const _ of ['joined', 'joined again']) {
      await listenToMain(page)
      await expectHeard(page)
      await expect(page.getByTestId('monitor-stats')).toContainText(
        /Delay \d+ ms/,
      )
      await page.getByTestId('monitor-stop').click()
      await expectNothingHeard(page)
    }

    // Left by leaving the page, joined again.
    await listenToMain(page)
    await expectHeard(page)
    await page.reload()
    await listenToMain(page)
    await expectHeard(page)
    await device.close()
  })

  test('on the computer itself it is heard too, on the audio thread', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await measureSpeakers(page)
    await page.goto('/mixing/monitor')
    expect(
      await page.evaluate(() => 'audioWorklet' in AudioContext.prototype),
    ).toBe(true)
    await listenToMain(page)
    await expectHeard(page)
    await page.getByTestId('monitor-stop').click()
    await expectNothingHeard(page)
  })

  test('a browser that holds the sound back is said, and a tap brings it', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    // As a blocking browser does: resume() neither works nor fails, it waits.
    await page.addInitScript(() => {
      const w = window as unknown as { blocked: boolean }
      w.blocked = true
      const Original = window.AudioContext
      window.AudioContext = class extends Original {
        constructor(options?: AudioContextOptions) {
          super(options)
          if (!w.blocked) return
          // It starts held back: no event ever says so.
          this.addEventListener('statechange', (event) => {
            if (w.blocked) event.stopImmediatePropagation()
          })
          void super.suspend()
        }
        override resume() {
          return w.blocked ? new Promise<void>(() => {}) : super.resume()
        }
      }
    })
    await measureSpeakers(page)
    await page.goto('/mixing/monitor')
    await page.getByTestId('monitor-listen-main').click()
    await expect(
      page.getByText('Your browser or phone is holding the sound back.'),
    ).toBeVisible()
    await expect(page.getByTestId('monitor-now')).toContainText('Paused')

    await page.evaluate(() => {
      ;(window as unknown as { blocked: boolean }).blocked = false
    })
    await page.getByTestId('monitor-resume').click()
    await expect(page.getByTestId('monitor-resume')).toHaveCount(0)
    await expectHeard(page)
  })

  test('a mix with no sound on it says so, until sound comes', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    let silent = true
    await page.routeWebSocket(STREAM, (ws) => {
      const server = ws.connectToServer()
      server.onMessage((message) => {
        if (typeof message === 'string' || !silent) ws.send(message)
      })
    })
    await page.goto('/mixing/monitor')
    await listenToMain(page)
    const notice = page.getByTestId('monitor-silent')
    await expect(notice).toHaveText(
      'This mix is silent. Check that something is playing and that the mix is up on the mixer.',
      { timeout: 12_000 },
    )
    silent = false
    await expect(notice).toHaveCount(0)
  })
})
