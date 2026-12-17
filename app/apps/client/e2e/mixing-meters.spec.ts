import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Meters and the analyser on the Mixing page (CH-271), against the practice
 * mixer: strips draw their level, a clip holds until clicked, the Detail pane
 * shows gain reduction, the analyser under the EQ and as its own panel, and
 * the console streams only while the page is visible, focused and open.
 */

const VOX = { kind: 'channel', number: 13 } as const

async function usePracticeMixer(request: APIRequestContext) {
  const res = await request.post('/api/mixing/connect', {
    data: { kind: 'practice' },
  })
  expect((await res.json()).data.state).toBe('connected')
}

async function write(request: APIRequestContext, param: string, value: number) {
  const res = await request.post('/api/mixing/apply', {
    data: { changes: [{ target: VOX, param, value }] },
  })
  expect(res.ok()).toBe(true)
}

async function streaming(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/meters/streaming')).json())
    .data as { levels: boolean; rta: boolean }
}

/** How many of a canvas's pixels are drawn in more than its background: 0 for a blank meter. */
async function ink(page: Page, testId: string): Promise<number> {
  return page.getByTestId(testId).evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const { data } = canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
    const key = (at: number) =>
      `${data[at]},${data[at + 1]},${data[at + 2]},${data[at + 3]}`
    const counts = new Map<string, number>()
    for (let at = 0; at < data.length; at += 4) {
      counts.set(key(at), (counts.get(key(at)) ?? 0) + 1)
    }
    const background = Math.max(...counts.values())
    return data.length / 4 - background
  })
}

/** Hides or shows the page as a switched tab does. */
async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((isHidden) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (isHidden ? 'hidden' : 'visible'),
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

/** Moves focus to another window, or back. */
async function setFocused(page: Page, focused: boolean) {
  await page.evaluate((hasFocus) => {
    document.hasFocus = () => hasFocus
    window.dispatchEvent(new Event(hasFocus ? 'focus' : 'blur'))
  }, focused)
}

test.describe('Mixing meters', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await usePracticeMixer(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('strips draw their level only while the page is visible, focused and open', async ({
    page,
    request,
  }) => {
    // Nobody watches yet: an agent's read (the API spec) holds them for 10 s.
    await expect
      .poll(async () => (await streaming(request)).levels, { timeout: 15_000 })
      .toBe(false)
    await page.goto('/mixing?view=mixer')
    await expect.poll(async () => (await streaming(request)).levels).toBe(true)
    await expect.poll(() => ink(page, 'mixing-meter-ch/13')).toBeGreaterThan(0)
    // The main LR is stereo; DCAs have no meter.
    await expect(page.getByTestId('mixing-meter-main/st')).toBeVisible()
    await expect(page.getByTestId('mixing-meter-dca/1')).toHaveCount(0)

    await setHidden(page, true)
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
    await setHidden(page, false)
    await expect.poll(async () => (await streaming(request)).levels).toBe(true)

    await setFocused(page, false)
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
    await setFocused(page, true)
    await expect.poll(async () => (await streaming(request)).levels).toBe(true)

    await page.getByTestId('mixing-view-timeline').click()
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
  })

  test('a clip lights in magenta and holds until clicked', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    const light = page.getByTestId('mixing-clip-ch/13')
    await expect(light).toHaveAttribute('data-clipped', 'false')
    await expect(light).toBeDisabled()
    try {
      await write(request, 'preamp/trim', 18)
      await expect(light).toHaveAttribute('data-clipped', 'true')
    } finally {
      await write(request, 'preamp/trim', 0)
    }
    // It holds after the level falls back, until the operator clears it.
    await page.waitForTimeout(500)
    await expect(light).toHaveAttribute('data-clipped', 'true')
    const color = await light.evaluate(
      (node) => getComputedStyle(node).backgroundColor,
    )
    const clip = await light.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--ch-clip')
        .trim(),
    )
    expect(clip).not.toBe('')
    expect(color).not.toBe('rgba(0, 0, 0, 0)')
    await light.click()
    await expect(light).toHaveAttribute('data-clipped', 'false')
  })

  test('the Detail pane shows gain reduction, the analyser under the EQ and as a spectrum or spectrogram', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect.poll(async () => (await streaming(request)).rta).toBe(true)

    await expect(page.getByTestId('mixing-gate-gr')).toBeVisible()
    await expect(page.getByTestId('mixing-comp-gr')).toBeVisible()
    await expect.poll(() => ink(page, 'mixing-eq-rta')).toBeGreaterThan(100)

    const analyser = page.getByTestId('mixing-analyser')
    await analyser.scrollIntoViewIfNeeded()
    await expect(page.getByTestId('mixing-analyser-source')).toHaveText(
      /^Measuring /,
    )
    await expect
      .poll(() => ink(page, 'mixing-analyser-canvas'))
      .toBeGreaterThan(100)

    await page.getByTestId('mixing-analyser-spectrogram').click()
    await expect(analyser).toHaveAttribute('data-view', 'spectrogram')
    await expect
      .poll(() => ink(page, 'mixing-analyser-canvas'))
      .toBeGreaterThan(100)
    // The choice stays after a reload.
    await page.reload()
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(page.getByTestId('mixing-analyser')).toHaveAttribute(
      'data-view',
      'spectrogram',
    )

    // A DCA has no meters: the analyser stops.
    await page.getByTestId('mixing-strip-dca/1-select').click()
    await expect.poll(async () => (await streaming(request)).rta).toBe(false)
  })
})

test.describe('Mixing meters on a phone', () => {
  // A touch screen: controls take their 44px targets.
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await usePracticeMixer(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('on a phone the analyser fits the width and its controls are 44px', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/13-select').tap()
    // On a phone the Detail pane opens as a sheet.
    await page.getByTestId('mixing-pane-toggle-detail').tap()
    const analyser = page.getByTestId('mixing-analyser')
    await analyser.scrollIntoViewIfNeeded()
    const box = await analyser.boundingBox()
    expect(box?.width).toBeLessThanOrEqual(390)
    const toggle = await page
      .getByTestId('mixing-analyser-spectrogram')
      .boundingBox()
    expect(toggle?.height).toBeGreaterThanOrEqual(44)
    const clip = await page
      .getByTestId('mixing-clip-ch/13')
      .evaluate((node) => {
        const after = getComputedStyle(node, '::after')
        return { top: after.top, left: after.left }
      })
    // The clip light's hit area reaches 44px on touch.
    expect(clip).toEqual({ top: '-20px', left: '-20px' })
  })
})
