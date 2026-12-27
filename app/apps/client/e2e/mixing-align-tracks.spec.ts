import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { replaceTakeFile } from './helpers/replace-take-file'

/**
 * Mixing › Recordings › Line up two mics: a recording whose tracks 1 and 2 are
 * the same noise, track 2 1.5 ms later and upside down. The panel measures
 * them over 5 s from the playhead, says it in words, applies the polarity and
 * the delay as one change and Undo takes it back; in light and dark, on a
 * phone with 44px targets, and in Romanian.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const RATE = 48000

/** A mono 24-bit WAV of these samples (-1..1). */
function wav(samples: Float64Array) {
  const data = Buffer.alloc(samples.length * 3)
  samples.forEach((s, i) => {
    data.writeIntLE(Math.round(s * 0x7fffff), i * 3, 3)
  })
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVE', 8)
  head.write('fmt ', 12)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(RATE, 24)
  head.writeUInt32LE(RATE * 3, 28)
  head.writeUInt16LE(3, 32)
  head.writeUInt16LE(24, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

/** Track 1 noise, track 2 the same 72 samples (1.5 ms) later and inverted. */
function kickPair() {
  let seed = 11
  const a = new Float64Array(RATE * 2)
  for (let i = 0; i < a.length; i++) {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    a[i] = (seed / 2 ** 31 - 0.5) * 0.5
  }
  return [a, a.map((_, i) => -(a[i - 72] ?? 0))] as const
}

interface Recording {
  id: string
  name: string
}

async function preparedTake(request: APIRequestContext, name: string) {
  const { recording } = await tool<{ recording: Recording }>(
    request,
    'recording_start',
    { name, routing: 'apply' },
  )
  // The take's length: the tracks written over it are 2 s long.
  await new Promise((r) => setTimeout(r, 2500))
  await tool(request, 'recording_stop', { recordingId: recording.id })
  const files = await tool<{ tracks: { index: number; file: string }[] }>(
    request,
    'recording_files',
    { recordingId: recording.id },
  )
  const [a, b] = kickPair()
  replaceTakeFile(files.tracks.find((t) => t.index === 1)!.file, wav(a))
  replaceTakeFile(files.tracks.find((t) => t.index === 2)!.file, wav(b))
  return recording
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
}

async function openAlign(page: Page, recording: Recording) {
  await page.goto('/mixing/?view=recordings')
  await page
    .getByTestId(`mixing-recordings-row-${recording.id}`)
    .locator('button[aria-pressed]')
    .click()
  await page.getByTestId('mixing-recordings-align-open').click()
  const panel = page.getByTestId('mixing-recordings-align')
  await expect(panel).toBeVisible()
  await panel.getByTestId('mixing-recordings-align-a').selectOption('1')
  await panel.getByTestId('mixing-recordings-align-b').selectOption('2')
  return panel
}

async function invert2(request: APIRequestContext) {
  const [value] = await tool<{ value: unknown }[]>(
    request,
    'osc_get_parameter',
    { address: ['/ch/02/preamp/invert'] },
  )
  return value?.value
}

test.describe('Mixing: line up two mics from a recording', () => {
  let take: Recording

  test.beforeAll(async ({ request }) => {
    test.setTimeout(60_000)
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    await request.post('/api/mixing/tools/playback_stop', { data: {} })
    await request.post('/api/mixing/tools/recording_stop', { data: {} })
    take = await preparedTake(request, `Kick in and out ${Date.now()}`)
  })

  test.afterAll(async ({ request }) => {
    if (take) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId: take.id },
      })
    }
    await request.post('/api/mixing/disconnect')
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`measures, applies and undoes (${theme})`, async ({
      page,
      request,
    }, info) => {
      await setTheme(page, theme)
      await setAppLanguage(page, 'en')
      await page.setViewportSize({ width: 1440, height: 900 })
      const panel = await openAlign(page, take)
      await panel.getByTestId('mixing-recordings-align-measure').click()
      const result = panel.getByTestId('mixing-recordings-align-result')
      await expect(result).toContainText(
        /arrives 1\.5 ms after .* \(about 51 cm\)/,
      )
      await expect(result).toContainText('Opposite polarity')
      await expect(result).toContainText('polarity opposite')
      await expect(result).toContainText('delayed 1.5 ms')
      await page.screenshot({
        path: info.outputPath(`align-${theme}.png`),
      })

      await result.getByTestId('mixing-recordings-align-apply').click()
      await expect(result).toContainText('Applied as one change.')
      await expect.poll(() => invert2(request)).toBe(true)
      await result.getByTestId('mixing-recordings-align-undo').click()
      await expect(
        result.getByTestId('mixing-recordings-align-apply'),
      ).toBeVisible()
      await expect.poll(() => invert2(request)).toBe(false)
    })
  }

  test('on a phone in Romanian: 44px targets and Romanian words', async ({
    page,
  }, info) => {
    await setAppLanguage(page, 'ro')
    await page.setViewportSize({ width: 390, height: 844 })
    const panel = await openAlign(page, take)
    const measure = panel.getByTestId('mixing-recordings-align-measure')
    await measure.click()
    const result = panel.getByTestId('mixing-recordings-align-result')
    await expect(result).toContainText('Polaritate opusă')
    await expect(result).toContainText('ajunge cu 1,5 ms după')
    await expect(result).toContainText('Pe consolă')
    for (const target of [
      measure,
      panel.getByTestId('mixing-recordings-align-a'),
      result.getByTestId('mixing-recordings-align-apply'),
    ]) {
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await panel.screenshot({ path: info.outputPath('align-ro-phone.png') })
  })
})
