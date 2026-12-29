import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'
import { openRoomPart } from './helpers/room-parts'

/**
 * Mixing › Rooms › Acoustics (CH-294): an analysed measurement shown per
 * speaker (measured and target response, the suggested EQ as numbered
 * points, RT60, peaks and dips, alignment), a point nudged with the arrow
 * keys, applied to the practice X32 as the person left it and undone back
 * to the console's earlier values. The analysis is room-acoustics' own
 * golden output for a 5 × 4 m box room.
 */

type Value = boolean | number | string

const ROOM = 'acoustics-spec-hall'
const MEASUREMENT = '2026-12-18-hall-sweep'
const GOLDEN = fileURLToPath(
  new URL(
    '../../../tauri/crates/room-acoustics/tests/golden/data/analyze.json',
    import.meta.url,
  ),
)

/** What the sub's corrections touch on bus 6, its mix. */
const BUS6 = [
  '/bus/06/eq/on',
  ...[1, 2, 3, 4, 5, 6].flatMap((b) =>
    ['type', 'f', 'g', 'q'].map((p) => `/bus/06/eq/${b}/${p}`),
  ),
  '/bus/06/mix/fader',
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

/** The box room's analysis, written where measure_analyze writes results.json. */
async function writeResults(request: APIRequestContext) {
  const [box] = JSON.parse(readFileSync(GOLDEN, 'utf8')) as {
    results: Record<string, unknown>
  }[]
  const { plots: _plots, ...results } = box?.results ?? {}
  // The sub's cut with its reason as this port says it to the app, beside the Python's English.
  const sub = (
    results.speakers as Record<
      string,
      { suggestions: { peq: Record<string, unknown>[] } }
    >
  ).sub
  sub.suggestions.peq[0].reasonText = {
    key: 'measure.band.withMode',
    params: {
      reason: { key: 'measure.band.cutResonance', params: { freq: 35 } },
      mode: 'length mode 1',
      modeFreq: 34,
    },
  }
  const info = await (await request.get('/api/database/info')).json()
  const dir = join(
    info.data.dataDir as string,
    'mixing',
    'rooms',
    ROOM,
    'measurements',
    MEASUREMENT,
  )
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'results.json'), JSON.stringify(results))
}

test.describe('Mixing: a room’s acoustics', () => {
  test.describe.configure({ mode: 'serial' })

  let original: Value[] = []

  test.beforeAll(async ({ request }) => {
    expect(
      (await (await connectFreshPracticeMixer(request)).json()).data.state,
    ).toBe('connected')
    original = await read(request, BUS6)
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Acoustics spec hall',
      dimensions: { length: 5, width: 4, height: 2.6 },
    })
    expect(room.id).toBe(ROOM)
    for (const speaker of [
      { name: 'Left', role: 'main-left', output: { kind: 'main-l' } },
      { name: 'Right', role: 'main-right', output: { kind: 'main-r' } },
      { name: 'Sub', role: 'sub', output: { kind: 'bus', number: 6 } },
    ]) {
      await tool(request, 'room_set_speaker', { roomId: ROOM, ...speaker })
    }
    await tool(request, 'room_link_measurement', {
      roomId: ROOM,
      id: MEASUREMENT,
      title: 'Sweep of the hall',
      kind: 'sweep',
    })
    await writeResults(request)
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'room_delete', { roomId: ROOM, confirm: true })
    // Whatever a failed test left on bus 6 goes with the practice scene.
    await resetPracticeMixer(request)
  })

  test('a room with no measurement says where to measure it', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-list-main').click()
    await openRoomPart(page, 'measure', 'acoustics')
    await expect(page.getByTestId('room-acoustics-empty')).toContainText(
      'Take one in New measurement',
    )
  })

  test('the analysis per speaker, a nudged EQ point applied to the console and undone', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${ROOM}`).click()
    await openRoomPart(page, 'measure', 'acoustics')

    await expect(page.getByTestId('room-response-measured')).toBeVisible()
    // The box room's target is flat: the 0 dB line, not drawn again.
    await expect(page.getByTestId('room-response-target')).toHaveCount(0)
    await expect(page.getByTestId('room-rt60')).toContainText('0.4 s')
    await expect(page.getByTestId('room-rt60')).toContainText('About 0.5 s')
    await expect(page.getByTestId('room-modes')).toContainText('dip')
    await expect(page.getByTestId('room-alignment')).toContainText('Sub → Left')
    await expect(page.getByTestId('room-alignment')).toContainText('+2.6 ms')

    // Left has nothing to correct; the sub has one cut at its length mode.
    await expect(page.getByTestId('room-eq-point-1')).toHaveCount(0)
    await page.getByTestId('room-acoustics-speaker').selectOption('sub')
    await expect(page.getByTestId('room-eq-band-1-gain')).toHaveValue('-5.5')
    await expect(page.getByTestId('room-eq-band-1')).toContainText(
      'length mode 1',
    )
    await expect(page.getByTestId('room-speaker-extras')).toContainText(
      'delay 2.6 ms, polarity inverted',
    )

    await page.getByTestId('room-eq-point-1').focus()
    await page.keyboard.press('ArrowUp')
    await expect(page.getByTestId('room-eq-band-1-gain')).toHaveValue('-5')
    await expect(page.getByTestId('room-acoustics-reset')).toBeVisible()

    await page.getByTestId('room-acoustics-apply').click()
    const status = page.getByTestId('room-acoustics-status')
    await expect(status).toContainText('on the console since')
    // Bus 6 feeds no known socket: delay and polarity are left to the person.
    await expect(status).toContainText('by hand')
    await expect(page.getByTestId('room-acoustics-reset')).toHaveCount(0)
    const [gain, freq] = await read(request, [
      '/bus/06/eq/1/g',
      '/bus/06/eq/1/f',
    ])
    expect(gain).toBe(-5)
    expect(Math.abs((freq as number) - 35.1)).toBeLessThan(1)

    // What was applied is what shows after a reload: the person's point.
    await page.reload()
    await page.getByTestId(`room-list-${ROOM}`).click()
    await openRoomPart(page, 'measure', 'acoustics')
    await page.getByTestId('room-acoustics-speaker').selectOption('sub')
    await expect(page.getByTestId('room-eq-band-1-gain')).toHaveValue('-5')

    await page.getByTestId('room-acoustics-undo').click()
    await expect(status).toContainText('earlier values back')
    expect(await read(request, BUS6)).toEqual(original)
    await expect(page.getByTestId('room-acoustics-undo')).toHaveCount(0)
  })

  test('a suggested band says why in the app language', async ({ page }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${ROOM}`).click()
    await openRoomPart(page, 'measure', 'acoustics')
    await page.getByTestId('room-acoustics-speaker').selectOption('sub')
    await expect(page.getByTestId('room-eq-band-1')).toContainText(
      'Taie o rezonanță a sălii în jur de 35 Hz (length mode 1, 34 Hz)',
    )
  })

  test('on a phone an EQ point is at least 44 px to touch', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${ROOM}`).click()
    await openRoomPart(page, 'measure', 'acoustics')
    await page.getByTestId('room-acoustics-speaker').selectOption('sub')
    const hit = await page
      .getByTestId('room-eq-point-1')
      .locator('circle')
      .first()
      .boundingBox()
    expect(hit?.width).toBeGreaterThanOrEqual(44)
    expect(hit?.height).toBeGreaterThanOrEqual(44)
  })
})
