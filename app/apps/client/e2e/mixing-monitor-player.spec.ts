import {
  type APIRequestContext,
  expect,
  type Page,
  test,
  type WebSocketRoute,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The Monitor audio player on the practice mixer: leaving the page closes
 * its stream; a dropped stream reconnects by itself ("Reconnecting…"
 * meanwhile); audio the device suspends comes back from "Tap to resume";
 * a refusal retrying won't change (the mix released) ends it with its
 * reason in the app's language.
 */

test.describe.configure({ mode: 'serial' })

const STREAM = '**/api/mixing/monitor/stream**'

const tool = (
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
) => request.post(`/api/mixing/tools/${name}`, { data: input })

async function streams(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/monitor')).json()).data
    .streams as { mixKey: string; listeners: number }[]
}

/** Opens Monitor audio and listens to Main L/R until decoded audio plays. */
async function listenToMain(page: Page) {
  await page.goto('/mixing/monitor')
  await page.getByTestId('monitor-listen-main').click()
  await expect(page.getByTestId('monitor-now-label')).toHaveText('Main L/R')
  await expect(page.getByTestId('monitor-stats')).toContainText(
    /Delay \d+ ms/,
    { timeout: 10_000 },
  )
}

test.describe('Mixing: the Monitor audio player', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    await tool(request, 'osc_set_parameter', {
      params: ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
      })),
    })
  })

  test.beforeEach(async ({ request }) => {
    await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    await request.post('/api/mixing/disconnect')
  })

  test('leaving Monitor audio closes its stream', async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await listenToMain(page)
    expect(await streams(request)).toEqual([{ mixKey: 'main', listeners: 1 }])

    await page.getByRole('link', { name: 'Back to Mixing' }).click()
    await expect(page).toHaveURL(/\/mixing$/)
    await expect.poll(() => streams(request)).toEqual([])
  })

  test('a dropped stream reconnects by itself, "Reconnecting…" meanwhile', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    // The first socket goes through; the second is held open and silent, so "Reconnecting…" stays to be seen.
    const sockets: { page: WebSocketRoute; server?: WebSocketRoute }[] = []
    await page.routeWebSocket(STREAM, (ws) => {
      sockets.push({
        page: ws,
        server: sockets.length === 1 ? undefined : ws.connectToServer(),
      })
    })
    // The network drops: both ends close.
    const drop = async (index: number) => {
      await sockets[index]?.server?.close()
      await sockets[index]?.page.close()
    }
    await listenToMain(page)

    await drop(0)
    const status = page.getByTestId('monitor-now-status')
    await expect(status).toHaveText('Reconnecting…')
    await expect(page.getByTestId('monitor-stop')).toBeVisible()
    await expect.poll(() => sockets.length).toBe(2)

    await drop(1)
    await expect(page.getByTestId('monitor-now-label')).toHaveText('Main L/R', {
      timeout: 10_000,
    })
    await expect(page.getByTestId('monitor-stats')).toContainText(
      /Delay \d+ ms/,
      { timeout: 10_000 },
    )
    expect(sockets).toHaveLength(3)
    await expect
      .poll(() => streams(request))
      .toEqual([{ mixKey: 'main', listeners: 1 }])

    await page.getByTestId('monitor-stop').click()
    await expect.poll(() => streams(request)).toEqual([])
  })

  test('audio the device suspends comes back from "Tap to resume"', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    // Stands in for a phone's interruption (a call, the lock screen): the context suspends and refuses to resume
    // until a tap.
    await page.addInitScript(() => {
      const w = window as unknown as {
        monitorContexts: AudioContext[]
        refuseResume: boolean
      }
      w.monitorContexts = []
      w.refuseResume = false
      const Original = window.AudioContext
      window.AudioContext = class extends Original {
        constructor(options?: AudioContextOptions) {
          super(options)
          w.monitorContexts.push(this)
        }
        override resume() {
          return w.refuseResume
            ? Promise.reject(new Error('interrupted'))
            : super.resume()
        }
      }
    })
    await listenToMain(page)

    await page.evaluate(async () => {
      const w = window as unknown as {
        monitorContexts: AudioContext[]
        refuseResume: boolean
      }
      w.refuseResume = true
      await w.monitorContexts.at(-1)?.suspend()
    })
    const resume = page.getByTestId('monitor-resume')
    await expect(resume).toHaveText('Tap to resume')
    await expect(page.getByText('The phone paused the sound.')).toBeVisible()

    await page.evaluate(() => {
      ;(window as unknown as { refuseResume: boolean }).refuseResume = false
    })
    await resume.click()
    await expect(resume).toHaveCount(0)
    expect(
      await page.evaluate(
        () =>
          (
            window as unknown as { monitorContexts: AudioContext[] }
          ).monitorContexts.at(-1)?.state,
      ),
    ).toBe('running')
    await expect(page.getByTestId('monitor-stats')).toContainText(
      /Delay \d+ ms/,
    )
    await page.getByTestId('monitor-stop').click()
  })

  test('a released mix ends it with its reason, in Romanian too', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing/monitor')
    await page.getByTestId('monitor-listen-main').click()
    await expect(page.getByTestId('monitor-now-label')).toHaveText('Main L/R')
    await expect.poll(() => streams(request)).toHaveLength(1)

    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    const status = page.getByTestId('monitor-now-status')
    await expect(status).toHaveText('Cineva a scos acest mix de pe USB.')
    await expect(status).toHaveAttribute('role', 'alert')
    await expect(page.getByTestId('monitor-stop')).toHaveCount(0)
    await expect.poll(() => streams(request)).toEqual([])
  })
})
