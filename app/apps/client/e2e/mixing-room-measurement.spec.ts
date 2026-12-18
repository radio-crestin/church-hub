import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * Mixing › Rooms › Measurement (CH-294): a measurement mic saved on a console
 * input, that input set up for it on the practice X32 and put back exactly,
 * its level heard on the console's meter, a speaker swept on the practice
 * card and analysed, and the room's measurements opened in Acoustics. The
 * practice card's outputs go nowhere and its inputs play a band, so the
 * sweep is checked for what the screen shows, not its values.
 */

type Value = boolean | number | string

const ROOM = 'measurement-spec-hall'
const MEASUREMENT = '2026-12-18-measurement-spec'
/** What setting up input 16 for the mic touches. */
const CH16 = [
  '/headamp/015/phantom',
  '/headamp/015/gain',
  '/ch/16/config/name',
  '/ch/16/mix/on',
  '/ch/16/eq/on',
  '/ch/16/dyn/on',
  '/ch/16/gate/on',
]

async function tool<T = unknown>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function read(request: APIRequestContext, addresses: string[]) {
  const values = await tool<{ value: Value }[]>(request, 'osc_get_parameter', {
    address: addresses,
  })
  return values.map((v) => v.value)
}

async function removeSetups(request: APIRequestContext) {
  for (const setup of await tool<
    { id: string; mixer?: { configuredAt?: string } }[]
  >(request, 'capture_list_setups')) {
    if (setup.mixer?.configuredAt)
      await tool(request, 'capture_restore_mixer_input', {
        setupId: setup.id,
        force: true,
      })
    await tool(request, 'capture_remove_setup', { setupId: setup.id })
  }
}

test.describe('Mixing: measuring a room', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')
    await removeSetups(request)
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Measurement spec hall',
      dimensions: { length: 12, width: 8, height: 4 },
    })
    expect(room.id).toBe(ROOM)
    await tool(request, 'room_link_measurement', {
      roomId: ROOM,
      id: MEASUREMENT,
      title: 'Sweep before the service',
      kind: 'sweep',
    })
  })

  test.afterAll(async ({ request }) => {
    await removeSetups(request)
    await tool(request, 'room_delete', { roomId: ROOM, confirm: true })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await resetPracticeMixer(request)
    await request.post('/api/mixing/disconnect')
  })

  test('the mic saved on an input, the input set up and put back, its level heard, a measurement opened', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    const before = await read(request, CH16)
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${ROOM}`).click()
    await page.getByTestId('room-tab-measurement').click()

    // No mic yet: the form, with the usual measurement mic.
    await expect(page.getByTestId('room-mic-model')).toHaveValue(
      'Behringer ECM8000',
    )
    await page.getByTestId('room-mic-input').fill('16')
    await page.getByTestId('room-mic-input').press('Enter')
    await page.getByTestId('room-mic-save').click()
    await expect(page.getByTestId('room-mic-summary')).toContainText(
      'Behringer ECM8000 on input 16, gain 30 dB · phantom on',
    )
    await expect(page.getByTestId('room-mic-state')).toContainText(
      'set up for the mic yet',
    )
    await expect(page.getByTestId('room-level-check')).toBeDisabled()

    await page.getByTestId('room-mic-configure').click()
    await expect(page.getByTestId('room-mic-state')).toContainText(
      'The console is set up for it',
    )
    const [phantom, , name] = await read(request, CH16)
    expect(phantom).toBe(true)
    expect(name).toBe('MEAS MIC')

    // Nothing is plugged into input 16 of the practice mixer.
    await page.getByTestId('room-level-check').click()
    await expect(page.getByTestId('room-level-result')).toContainText('peak', {
      timeout: 15_000,
    })

    await page.getByTestId('room-mic-restore').click()
    await expect(page.getByTestId('room-mic-configure')).toBeVisible()
    expect(await read(request, CH16)).toEqual(before)

    await page.getByTestId(`room-measurement-${MEASUREMENT}-open`).click()
    await expect(page.getByTestId('room-tab-acoustics')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByTestId('room-acoustics-pending')).toBeVisible()
  })

  test('a speaker swept from the app, analysed and opened in Acoustics', async ({
    page,
    request,
  }) => {
    await removeSetups(request)
    // The practice card's input 25 plays the room's tone: the quietest.
    await tool(request, 'capture_save_setup', {
      name: 'Practice card mic',
      mic: { name: 'Behringer ECM8000', needsPhantom: true },
      route: 'mixer',
      mixer: { input: 25 },
      computer: { inputDevice: 'practice' },
    })
    await tool(request, 'room_set_mic_position', {
      roomId: ROOM,
      name: 'Mix',
      position: { x: 4, y: 8, z: 1.2 },
      primary: true,
    })
    await tool(request, 'room_set_speaker', {
      roomId: ROOM,
      name: 'Fill',
      role: 'fill',
      position: { x: 1, y: 0.5, z: 2 },
      output: { kind: 'bus', number: 5 },
    })
    // A measurement never raises a speaker's feed itself.
    const on = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          ['/bus/05/mix/on', true],
          ['/bus/05/mix/fader', -10],
        ].map(([param, value]) => ({
          target: { kind: 'console' },
          param,
          value,
        })),
      },
    })
    expect(on.status(), await on.text()).toBe(200)

    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${ROOM}`).click()
    await page.getByTestId('room-tab-measurement').click()
    const step = page.getByTestId('room-measure-speakers')
    await expect(step.getByLabel('Fill')).toBeChecked()
    const measure = page.getByTestId('room-sweep-measure')
    await expect(measure).toHaveText('Measure 1 speaker')
    await expect(measure).toBeDisabled()
    // Warned, but a console-fed speaker still needs the sweep's channel.
    await step.getByLabel('Everyone nearby has been warned').check()
    await expect(measure).toBeDisabled()
    await page.getByTestId('room-sweep-channel').fill('20')
    await page.getByTestId('room-sweep-channel').press('Enter')
    await page.getByTestId('room-sweep-playback').fill('20')
    await page.getByTestId('room-sweep-playback').press('Enter')
    await measure.click()

    await expect(page.getByTestId('room-sweep-outcome-fill')).toContainText(
      'peak',
      { timeout: 60_000 },
    )
    await expect(page.getByTestId('room-sweep-positions')).toContainText(
      '1 mic position measured',
    )
    await page.getByTestId('room-sweep-analyze').click()
    await expect(page.getByTestId('room-tab-acoustics')).toHaveAttribute(
      'aria-selected',
      'true',
      { timeout: 60_000 },
    )
    await expect(page.getByTestId('room-response-chart')).toBeVisible()
  })

  test('a measurement running elsewhere shows on the tab and holds Measure until it ends', async ({
    page,
    request,
    baseURL,
  }) => {
    await removeSetups(request)
    const { setup } = await tool<{ setup: { id: string } }>(
      request,
      'capture_save_setup',
      {
        name: 'Practice card mic',
        mic: { name: 'Behringer ECM8000', needsPhantom: true },
        route: 'mixer',
        mixer: { input: 25 },
        computer: { inputDevice: 'practice' },
      },
    )
    const mic = await tool<{ id: string }>(request, 'room_set_mic_position', {
      roomId: ROOM,
      name: 'Pulpit',
      position: { x: 4, y: 2, z: 1.2 },
    })
    const speaker = await tool<{ id: string }>(request, 'room_set_speaker', {
      roomId: ROOM,
      name: 'Side fill',
      role: 'fill',
      position: { x: 7, y: 0.5, z: 2 },
      output: { kind: 'bus', number: 5 },
    })

    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${ROOM}`).click()
    await page.getByTestId('room-tab-measurement').click()
    const step = page.getByTestId('room-measure-speakers')
    await step.getByLabel('Everyone nearby has been warned').check()
    await page.getByTestId('room-sweep-channel').fill('20')
    await page.getByTestId('room-sweep-channel').press('Enter')
    await page.getByTestId('room-sweep-playback').fill('20')
    await page.getByTestId('room-sweep-playback').press('Enter')
    const measure = page.getByTestId('room-sweep-measure')
    await expect(measure).toBeEnabled()

    // An agent's long sweep, cancelled as a stopped agent does.
    const cookie = (await request.storageState()).cookies
      .map((c) => `${c.name}=${c.value}`)
      .join('; ')
    const cancel = new AbortController()
    const sweep = fetch(`${baseURL}/api/mixing/tools/measure_speakers`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: ROOM,
        setupId: setup.id,
        micPositionId: mic.id,
        speakerIds: [speaker.id],
        stimulus: { channel: 20, playbackChannel: 20 },
        sweep: { durationS: 30 },
        muteOtherSources: true,
        userAgreed: true,
      }),
      signal: cancel.signal,
    }).catch((error: Error) => error.name)

    await expect(page.getByTestId('room-measure-running')).toContainText(
      'A measurement has been running on this console',
    )
    await expect(measure).toBeDisabled()

    cancel.abort()
    expect(await sweep).toBe('AbortError')
    await expect(page.getByTestId('room-measure-running')).toHaveCount(0, {
      timeout: 10_000,
    })
    await expect(measure).toBeEnabled()
  })
})
