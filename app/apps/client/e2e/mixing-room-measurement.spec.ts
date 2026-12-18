import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Mixing › Rooms › Measurement (CH-294): a measurement mic saved on a console
 * input, that input set up for it on the practice X32 and put back exactly,
 * its level heard on the console's meter, and the room's measurements opened
 * in Acoustics.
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
})
