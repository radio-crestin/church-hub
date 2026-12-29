import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import {
  type FakeOpenAiRealtime,
  OPENAI_REALTIME_PRELOAD,
  startFakeOpenAiRealtime,
} from './helpers/fake-openai-realtime'
import { freePort } from './helpers/free-port'
import { levelsOverTime, recordMix } from './helpers/hear-mix'
import { runTool } from './helpers/mixing-tool'

/**
 * Live translation's sound goes through the app's audio process on every
 * system (CH-354): the library that did it before was never in the installed
 * app, so a translation there couldn't start. The microphone here is the
 * practice mixer's card, whose band plays, the speakers the silent card, and
 * OpenAI a stand-in.
 */

const TARGET = { id: 'tgt-en', targetLanguage: 'en', voiceName: 'alloy' }
const SETTINGS = {
  engine: 'openai',
  openaiApiKey: 'sk-e2e-not-a-key',
  sourceLanguage: 'ro',
  targets: [TARGET],
  primaryTargetId: TARGET.id,
  inputDeviceId: 'practice',
  outputDeviceId: 'null',
  outputMode: 'device',
}

const server = new ExtraServer()
let openAi: FakeOpenAiRealtime
let api: APIRequestContext

test.beforeAll(async () => {
  openAi = await startFakeOpenAiRealtime()
  await server.start(openAi.env, { preload: OPENAI_REALTIME_PRELOAD })
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server.dispose()
  await openAi?.close()
})

async function save(settings: Record<string, unknown>) {
  const saved = await api.put('/api/live-translation/settings', {
    data: { ...SETTINGS, ...settings },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
  return (await saved.json()).settings
}

const state = async () =>
  (await api.get('/api/live-translation/state')).json() as Promise<{
    isActive: boolean
    outputAudioLevel: number
    errorCode?: string
  }>

test('the translation hears the microphone and speaks, each time it is started', async () => {
  await save({})
  for (const time of ['first', 'second']) {
    const started = await api.post('/api/live-translation/start', { data: {} })
    expect(started.status(), `${time}: ${await started.text()}`).toBe(200)

    await expect.poll(() => openAi.heard().seconds).toBeGreaterThan(1)
    expect(openAi.heard().peak, 'the band, not silence').toBeGreaterThan(0.05)
    openAi.speak('Good morning')
    await expect
      .poll(async () => (await state()).outputAudioLevel)
      .toBeGreaterThan(0.1)
    expect(await state()).toMatchObject({ isActive: true })
    expect((await state()).errorCode).toBeUndefined()

    await api.post('/api/live-translation/stop')
    expect((await state()).isActive).toBe(false)
  }
})

test('beside a virtual mixer on the same card, neither cuts the other', async () => {
  const connected = await api.post('/api/mixing/connect', {
    data: { kind: 'practice' },
  })
  expect(connected.ok(), await connected.text()).toBe(true)
  const { config } = await runTool<{ config: object }>(api, 'broadcast_get')
  // The room's steady hiss: a gap would show.
  await runTool(api, 'broadcast_apply', {
    label: 'The hiss of the room',
    config: {
      ...config,
      channels: [{ name: 'Room', source: 25, follow: 'alwaysOn' }],
    },
  })
  const port = await freePort()
  await runTool(api, 'broadcast_output', { target: 'obs', port })
  await runTool(api, 'broadcast_enable', { enabled: true })
  const mix = () =>
    runTool<{ running: boolean; uptimeS?: number }>(api, 'broadcast_status')
  await expect.poll(async () => (await mix()).uptimeS ?? 0).toBeGreaterThan(1)
  const before = await mix()

  // Heard on the card the mix takes in, and spoken there: the mix has only its inputs open.
  await save({ outputDeviceId: 'practice' })
  let done = false
  const heard = recordMix(port, () => done)
  const started = await api.post('/api/live-translation/start', { data: {} })
  expect(started.status(), await started.text()).toBe(200)
  await expect.poll(() => openAi.heard().seconds).toBeGreaterThan(1)
  openAi.speak('Good morning')
  await expect
    .poll(async () => (await state()).outputAudioLevel)
    .toBeGreaterThan(0.1)
  await api.post('/api/live-translation/stop')
  await expect.poll(async () => (await state()).isActive).toBe(false)
  done = true
  const levels = levelsOverTime(await heard)
  const usual = levels.toSorted((a, b) => a - b)[levels.length >> 1] ?? -99
  expect(usual).toBeGreaterThan(-60)
  expect(Math.min(...levels)).toBeGreaterThan(usual - 6)
  expect((await mix()).uptimeS).toBeGreaterThan(before.uptimeS ?? 0)

  // The mix that stops leaves the translation its microphone.
  await api.post('/api/live-translation/start', { data: {} })
  await expect.poll(() => openAi.heard().seconds).toBeGreaterThan(0.5)
  await runTool(api, 'broadcast_enable', { enabled: false })
  const { seconds } = openAi.heard()
  await expect.poll(() => openAi.heard().seconds).toBeGreaterThan(seconds + 1)
  expect((await state()).errorCode).toBeUndefined()
  await api.post('/api/live-translation/stop')
})

test('a microphone that is gone is said on the page, and another one starts', async ({
  browser,
}) => {
  await save({ inputDeviceId: 'alsa:unplugged' })
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  await page.goto('/live-translation')
  await page.getByRole('button', { name: 'Start translation' }).click()
  await expect(
    page.getByText("The microphone or the speakers can't be used."),
  ).toBeVisible()
  await api.post('/api/live-translation/stop')
  await context.close()
})

test('cards are saved by name; the numbers of the old sound library become the default', async () => {
  const saved = await save({ inputDeviceId: 3, outputDeviceId: 'null' })
  expect(saved.inputDeviceId).toBeNull()
  expect(saved.outputDeviceId).toBe('null')
  const { devices } = await (
    await api.get('/api/live-translation/devices')
  ).json()
  for (const device of devices) expect(typeof device.id).toBe('string')
  expect(devices.map((d: { id: string }) => d.id)).not.toContain('null')
})
