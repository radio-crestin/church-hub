import { type APIRequestContext, expect, test } from '@playwright/test'

import { cancelRunningChecks } from './helpers/cancel-running-checks'
import { lanBaseUrl } from './helpers/lan-address'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * capture_level_check on an interface setup (CH-339, AI Mixing's level
 * check on the computer's capture): the mic recorded through the sound card
 * by the audio process, here the practice mixer's USB card (its inputs play
 * a band), judged with the change to make on the interface's own gain; a
 * dry run with no card; a window started by a tap on the phone page; and a
 * card or input that isn't there refused before anything is asked of the
 * phone. Needs the audio process (`bun run build:audio` in app/apps/server).
 */
test.describe.configure({ mode: 'serial' })

const VERDICTS = [
  'no-signal',
  'too-low',
  'low',
  'ok',
  'hot',
  'clipping',
  'unsteady',
]

interface Checked {
  channel: number
  device?: string
  inputChannel?: number
  peakDbfs: number
  verdict: string
  advice: string
  source: string
  gainChangeDb?: number
  suggestedGainDb?: number
  tappedAtMs?: number
  startedAfterTapMs?: number
  cancelled?: string
}

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, {
    data,
    timeout: 60_000,
  })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function refused(
  request: APIRequestContext,
  data: object,
): Promise<string> {
  const res = await request.post('/api/mixing/tools/capture_level_check', {
    data,
  })
  expect(res.status(), await res.text()).toBe(400)
  return (await res.json()).error as string
}

/** A request from a phone on the church network, signed in to nothing. */
async function phone(path: string, data?: object) {
  const res = await rawRequest(lanBaseUrl(), path, {
    method: data ? 'POST' : 'GET',
    ...(data && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
  })
  return { status: res.status, json: () => JSON.parse(res.body).data }
}

async function startPage(request: APIRequestContext): Promise<string> {
  const started = await tool<{ sessionId: string }>(
    request,
    'signal_phone_start',
    {
      title: 'Measurement mic',
      signal: { kind: 'pink-noise' },
      steps: [{ label: 'Measurement mic' }],
    },
  )
  return started.sessionId
}

async function saveSetup(
  request: APIRequestContext,
  name: string,
  computer: { inputDevice: string; inputChannel: number },
): Promise<string> {
  const saved = await tool<{ setup: { id: string } }>(
    request,
    'capture_save_setup',
    {
      name,
      mic: { name: 'Dayton UMM-6', connection: 'usb', needsPhantom: false },
      route: 'usb-interface',
      computer,
    },
  )
  return saved.setup.id
}

test.describe('Mixing: the level of a measurement mic on an audio interface', () => {
  let setupId = ''

  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    // The practice card's input 25 plays the room's tone.
    setupId = await saveSetup(request, 'Interface level spec mic', {
      inputDevice: 'practice',
      inputChannel: 25,
    })
  })

  test.afterAll(async ({ request }) => {
    await cancelRunningChecks(request)
    const setups = await tool<{ id: string }[]>(request, 'capture_list_setups')
    for (const setup of setups.filter((s) => s.id.startsWith('dayton-umm-6')))
      await tool(request, 'capture_remove_setup', { setupId: setup.id })
    await request.post('/api/mixing/disconnect')
  })

  test('a dry run needs no card and says what to turn on the interface', async ({
    request,
  }) => {
    const quiet = await tool<Checked>(request, 'capture_level_check', {
      setupId,
      simulate: { levelDbfs: -40 },
    })
    expect(quiet).toMatchObject({
      channel: 25,
      device: 'practice',
      inputChannel: 25,
      verdict: 'low',
      source: 'simulated',
      gainChangeDb: 22,
    })
    expect(quiet.suggestedGainDb).toBeUndefined()
    expect(quiet.advice).toContain('up about 22 dB')
    expect(quiet.advice).toContain('on the interface')
    // AI Mixing's pauseEngine: nothing to pause here, and the result says so.
    const hot = await tool<Checked & { pauseEngine?: string }>(
      request,
      'capture_level_check',
      { setupId, simulate: { levelDbfs: -5 }, pauseEngine: true },
    )
    expect(hot).toMatchObject({ verdict: 'hot', gainChangeDb: -13 })
    expect(hot.pauseEngine).toContain('nothing was paused')
    expect(quiet).not.toHaveProperty('pauseEngine')
    expect(hot.advice).toContain('down about 13 dB')
  })

  test('records the mic through the sound card and keeps it as the last check', async ({
    request,
  }) => {
    const heard = await tool<Checked>(request, 'capture_level_check', {
      setupId,
      seconds: 1,
    })
    expect(heard).toMatchObject({
      channel: 25,
      device: 'practice',
      source: 'sound-card',
    })
    expect(VERDICTS).toContain(heard.verdict)
    expect(heard.peakDbfs).toBeLessThan(0)
    const got = await tool<{
      setup: { lastLevelCheck?: { source: string; verdict: string } }
    }>(request, 'capture_get_setup', { setupId })
    expect(got.setup.lastLevelCheck).toMatchObject({
      source: 'sound-card',
      verdict: heard.verdict,
    })
  })

  test('records from the tap on the phone page, after its countdown', async ({
    request,
  }) => {
    const id = await startPage(request)
    const checking = request.post('/api/mixing/tools/capture_level_check', {
      data: {
        setupId,
        seconds: 1,
        startOn: {
          sessionId: id,
          prompt: 'Clap steadily at the mic for a second after tapping Start',
          countdownS: 1,
        },
      },
      timeout: 60_000,
    })
    await expect
      .poll(async () => (await phone(`/api/mixing/signal/${id}`)).json().prompt)
      .toEqual({
        text: 'Clap steadily at the mic for a second after tapping Start',
        countdownS: 1,
        seconds: 1,
      })
    const tappedAt = Date.now()
    const tapped = await phone(`/api/mixing/signal/${id}/phone`, {
      state: 'tapped',
      step: 0,
      source: 'signal',
    })
    expect(tapped.status).toBe(200)

    const res = await checking
    expect(res.status(), await res.text()).toBe(200)
    const checked = (await res.json()).data as Checked
    // The countdown, then a second of recording.
    expect(Date.now() - tappedAt).toBeGreaterThanOrEqual(2000)
    expect(checked.tappedAtMs).toBeGreaterThanOrEqual(tappedAt - 1000)
    expect(checked.startedAfterTapMs).toBeGreaterThanOrEqual(0)
    expect(checked.source).toBe('sound-card')
    expect(VERDICTS).toContain(checked.verdict)

    const page = (await phone(`/api/mixing/signal/${id}`)).json()
    expect(page.prompt).toBeNull()
    expect(page.message).toMatchObject({ key: 'listenDone', tone: 'ok' })
  })

  test('a Skip on the phone records nothing and keeps the last check', async ({
    request,
  }) => {
    const before = await tool<{ setup: { lastLevelCheck?: { date: string } } }>(
      request,
      'capture_get_setup',
      { setupId },
    )
    const id = await startPage(request)
    const checking = request.post('/api/mixing/tools/capture_level_check', {
      data: { setupId, startOn: { sessionId: id, prompt: 'Clap at the mic' } },
      timeout: 60_000,
    })
    await expect
      .poll(async () => (await phone(`/api/mixing/signal/${id}`)).json().prompt)
      .not.toBeNull()
    await phone(`/api/mixing/signal/${id}/phone`, {
      state: 'skipped',
      step: 0,
      source: 'signal',
    })
    const checked = (await (await checking).json()).data as Checked
    expect(checked).toEqual({ cancelled: 'The user tapped Skip.' })
    const after = await tool<{ setup: { lastLevelCheck?: { date: string } } }>(
      request,
      'capture_get_setup',
      { setupId },
    )
    expect(after.setup.lastLevelCheck?.date).toBe(
      before.setup.lastLevelCheck?.date,
    )
  })

  test('a card or an input that is not there is refused before the phone is asked', async ({
    request,
  }) => {
    const missingCard = await saveSetup(request, 'Interface spec, no card', {
      inputDevice: 'No such card',
      inputChannel: 1,
    })
    expect(await refused(request, { setupId: missingCard })).toContain(
      'No sound card "No such card"',
    )
    const noInput = await saveSetup(request, 'Interface spec, no input', {
      inputDevice: 'practice',
      inputChannel: 40,
    })
    const id = await startPage(request)
    expect(
      await refused(request, {
        setupId: noInput,
        startOn: { sessionId: id, prompt: 'Clap at the mic' },
      }),
    ).toContain("isn't one of them")
    expect((await phone(`/api/mixing/signal/${id}`)).json().prompt).toBeNull()
  })
})
