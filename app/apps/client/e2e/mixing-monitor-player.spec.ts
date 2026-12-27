import { startXr18Emulator } from '@church-hub/mixer-osc/testing'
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
 * a refusal retrying won't change (the mix released, a socket the server
 * refuses while it answers) ends it with its reason in the app's language;
 * so does the mixer changed for another;
 * a stream that never comes back stops after 8 tries, with its reason; one
 * that can't start says why at once (another program holds the sound card).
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
  await expect(page.getByTestId('monitor-stats')).toContainText(/Delay \d+ ms/)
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

  test('closing Monitor audio closes its stream; a click outside leaves it playing', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await listenToMain(page)
    expect(await streams(request)).toEqual([{ mixKey: 'main', listeners: 1 }])

    const modal = page.getByTestId('monitor-modal')
    await page.mouse.click(5, 5)
    await expect(modal).toBeVisible()
    expect(await streams(request)).toEqual([{ mixKey: 'main', listeners: 1 }])

    await modal.getByRole('button', { name: 'Close' }).click()
    await expect(modal).toHaveCount(0)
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
    await expect(page.getByTestId('monitor-now-label')).toHaveText('Main L/R')
    await expect(page.getByTestId('monitor-stats')).toContainText(
      /Delay \d+ ms/,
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
    await expect(
      page.getByText('Your browser or phone is holding the sound back.'),
    ).toBeVisible()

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

  test('a socket the server refuses while it answers ends with an error, not a reconnect', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    // Stands in for a socket that carries no credentials (the phone app off its tunnel, before the fix): the server
    // answers its upgrade with an error while every other request goes through.
    await page.addInitScript(() => {
      const Original = window.WebSocket
      const w = window as unknown as { streamAttempts: number }
      w.streamAttempts = 0
      window.WebSocket = class extends Original {
        constructor(url: string | URL, protocols?: string | string[]) {
          const refused = String(url).includes('/api/mixing/monitor/stream')
          if (refused) w.streamAttempts += 1
          super(refused ? `${url}&device=refused` : url, protocols)
        }
      }
    })
    await page.goto('/mixing/monitor')
    await page.getByTestId('monitor-listen-main').click()

    const status = page.getByTestId('monitor-now-status')
    await expect(status).toHaveText(
      "The server refused this device's stream. Update the app, or ask whoever runs Church Hub.",
    )
    await expect(status).toHaveAttribute('role', 'alert')
    await expect(page.getByTestId('monitor-stop')).toHaveCount(0)
    expect(
      await page.evaluate(
        () => (window as unknown as { streamAttempts: number }).streamAttempts,
      ),
    ).toBe(1)
    expect(await streams(request)).toEqual([])
  })

  test('a stream that never comes back stops after 8 tries', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.clock.install()
    // The first socket goes through; every later one opens and is told the audio process is away, which retrying
    // could clear.
    let sockets = 0
    let first: { page: WebSocketRoute; server: WebSocketRoute } | null = null
    await page.routeWebSocket(STREAM, (ws) => {
      sockets += 1
      if (!first) {
        first = { page: ws, server: ws.connectToServer() }
        return
      }
      ws.send(
        JSON.stringify({
          type: 'error',
          code: 'audioProcess',
          message: 'The audio process stopped.',
        }),
      )
    })
    await listenToMain(page)

    const live = first as {
      page: WebSocketRoute
      server: WebSocketRoute
    } | null
    await live?.server.close()
    await live?.page.close()
    const status = page.getByTestId('monitor-now-status')
    await expect(status).toHaveText('Reconnecting…')
    // 0.5 s, then twice as long each time up to 8 s: each retry is due within 8 s.
    for (let tries = 1; tries <= 8; tries++) {
      await page.clock.fastForward(8_000)
      await expect.poll(() => sockets).toBe(tries + 1)
    }
    await expect(status).toContainText(
      "Church Hub's sound part stopped on the church computer.",
    )
    await expect(status).toHaveAttribute('role', 'alert')
    await expect(page.getByTestId('monitor-stop')).toHaveCount(0)
    await page.clock.fastForward(60_000)
    expect(sockets).toBe(9)
    await expect.poll(() => streams(request)).toEqual([])
  })

  test('a sound card another program holds is said at once, with what to do', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    let sockets = 0
    // No card here can be held: the server's own answer for one that won't open (monitorEndOf) stands in.
    await page.routeWebSocket(STREAM, (ws) => {
      sockets += 1
      ws.send(
        JSON.stringify({
          type: 'error',
          code: 'cardNotOpened',
          message: 'The device is in use.',
        }),
      )
    })
    await page.goto('/mixing/monitor')
    await page.getByTestId('monitor-listen-main').click()
    const status = page.getByTestId('monitor-now-status')
    await expect(status).toContainText(
      'Another program there may be using it, such as AI Mixing or a recording program: close it, then listen again.',
    )
    await expect(status).toHaveAttribute('role', 'alert')
    expect(sockets).toBe(1)

    // A phone held sideways, scrolled past it to the mixes: the reason comes into view.
    await page.setViewportSize({ width: 844, height: 390 })
    const listen = page.getByTestId('monitor-listen-main')
    await listen.evaluate((button) => button.scrollIntoView())
    await expect(status).not.toBeInViewport()
    await listen.click()
    await expect(status).toBeInViewport({ ratio: 1 })
    expect(sockets).toBe(2)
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

  test('another mixer connected while one plays ends it, saying so', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await listenToMain(page)
    const other = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    try {
      const connected = await request.post('/api/mixing/connect', {
        data: { kind: 'xair', host: '127.0.0.1', port: other.port },
      })
      expect(connected.ok(), await connected.text()).toBe(true)
      const status = page.getByTestId('monitor-now-status')
      await expect(status).toHaveText(
        'The mixer was changed or disconnected. Pick a mix to listen again.',
      )
      await expect.poll(() => streams(request)).toEqual([])
    } finally {
      await connectFreshPracticeMixer(request)
      await other.close()
    }
  })
})
