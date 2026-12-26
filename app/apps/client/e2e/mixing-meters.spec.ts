import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openMixingView } from './helpers/open-mixing-view'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Meters and the analyser on the Mixing page (CH-271), against the practice
 * mixer: strips draw their level, a clip holds until clicked, the Detail pane
 * shows gain reduction, the analyser under the EQ and as its own panel, and
 * the console streams only while the page is visible and open, even while
 * another window has focus (as X AIR Edit's do).
 */

const VOX = { kind: 'channel', number: 13 } as const

async function usePracticeMixer(request: APIRequestContext) {
  const res = await connectFreshPracticeMixer(request)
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
/** How many of a canvas's pixels are clearly green: the `meter` colour. */
/** How many pixels of a canvas are clearly green or clearly red. */
async function hueInk(
  page: Page,
  testId: string,
  hue: 'green' | 'red',
): Promise<number> {
  return page.getByTestId(testId).evaluate((node, hue) => {
    const canvas = node as HTMLCanvasElement
    const { data } = canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let at = 0; at < data.length; at += 4) {
      const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
      if (hue === 'green' ? g > r + 40 && g > b + 20 : r > g + 80 && r > b + 80)
        count++
    }
    return count
  }, hue)
}

/**
 * A spectrogram's shape about a second after its first frame: how much of its top
 * and bottom rows hold a picture (the newest frame is at the top), how far
 * down its oldest row has moved since a moment after that frame, and how
 * green its painted rows are at the lows (20–25 Hz) and at a voice's notes
 * (360–720 Hz) on the EQ curve's 20 Hz – 20 kHz axis.
 */
async function spectrogramShape(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate(async (node) => {
    const canvas = node as HTMLCanvasElement
    const { width, height } = canvas
    const ctx = canvas.getContext('2d')!
    const read = () => ctx.getImageData(0, 0, width, height).data
    const rows = (from: number, to: number) => [
      Math.floor(from * height),
      Math.floor(to * height),
    ]
    const painted = (data: Uint8ClampedArray, from: number, to: number) => {
      const [y0, y1] = rows(from, to)
      let count = 0
      for (let y = y0!; y < y1!; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3]! > 0) count++
        }
      }
      return count / ((y1! - y0!) * width)
    }
    /** The lowest painted row, as a part of the height: where the oldest frame is. */
    const edge = (data: Uint8ClampedArray) => {
      for (let y = height - 1; y >= 0; y--) {
        if (data[(y * width + Math.floor(width / 2)) * 4 + 3]! > 0) {
          return (y + 1) / height
        }
      }
      return 0
    }
    const green = (data: Uint8ClampedArray, from: number, to: number) => {
      const [y0, y1] = rows(0, 0.15)
      let sum = 0
      let count = 0
      for (let y = y0!; y < y1!; y++) {
        for (let x = Math.floor(from * width); x < to * width; x++, count++) {
          const at = (y * width + x) * 4
          sum += data[at + 1]! - data[at]!
        }
      }
      return sum / count
    }
    const started = performance.now()
    while (
      painted(read(), 0, 0.05) < 0.9 &&
      performance.now() - started < 5000
    ) {
      await new Promise((done) => requestAnimationFrame(done))
    }
    await new Promise((done) => setTimeout(done, 200))
    const early = edge(read())
    // Until the oldest row has gone down a twelfth (10 rows, 0.5 s), or 2 s at most.
    const moving = performance.now()
    while (edge(read()) - early < 1 / 12 && performance.now() - moving < 2000) {
      await new Promise((done) => requestAnimationFrame(done))
    }
    const data = read()
    return {
      moved: edge(data) - early,
      top: painted(data, 0, 0.1),
      bottom: painted(data, 0.7, 1),
      lows: green(data, 0, 0.03),
      notes: green(data, 0.42, 0.52),
    }
  })
}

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

  test('strips draw their level while the page is visible and open, focused or not', async ({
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
    await expect
      .poll(() => hueInk(page, 'mixing-meter-ch/13', 'green'))
      .toBeGreaterThan(0)
    // The main LR is stereo; DCAs have no meter.
    await expect(page.getByTestId('mixing-meter-main/st')).toBeVisible()
    await expect(page.getByTestId('mixing-meter-dca/1')).toHaveCount(0)

    await setHidden(page, true)
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
    await setHidden(page, false)
    await expect.poll(async () => (await streaming(request)).levels).toBe(true)

    // Another window takes focus (an operator in OBS): the meters keep moving.
    await setFocused(page, false)
    await page.waitForTimeout(1_500)
    expect((await streaming(request)).levels).toBe(true)
    await expect.poll(() => ink(page, 'mixing-meter-ch/13')).toBeGreaterThan(0)
    await setFocused(page, true)

    // A full-scale peak, then the page is hidden: with nothing coming in,
    // the bar and its peak tick fall all the way back (1.5 s hold, then 7.5 s).
    try {
      await write(request, 'preamp/trim', 18)
      // At +18 dB the practice mixer reaches full scale at least every 3.1 s.
      await expect(page.getByTestId('mixing-clip-ch/13')).toHaveAttribute(
        'data-clipped',
        'true',
        { timeout: 10_000 },
      )
      await setHidden(page, true)
    } finally {
      await write(request, 'preamp/trim', 0)
    }
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
    await expect
      .poll(() => ink(page, 'mixing-meter-ch/13'), { timeout: 15_000 })
      .toBe(0)
    await setHidden(page, false)
    await page.getByTestId('mixing-clip-ch/13').click()
    await expect.poll(async () => (await streaming(request)).levels).toBe(true)

    // A view with no meters stops them.
    await openMixingView(page, 'recordings')
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
  })

  test('a meter is drawn only when it moves, 40 times a second at most', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const draws = new Map<string, number>()
      Object.assign(window, { __meterDraws: draws })
      const clear = CanvasRenderingContext2D.prototype.clearRect
      CanvasRenderingContext2D.prototype.clearRect = function (...box) {
        const id = this.canvas.dataset.testid ?? ''
        draws.set(id, (draws.get(id) ?? 0) + 1)
        clear.apply(this, box)
      }
    })
    await page.goto('/mixing?view=mixer')
    await expect.poll(() => ink(page, 'mixing-meter-ch/13')).toBeGreaterThan(0)
    const drawn = await page.evaluate(async () => {
      const draws = (window as unknown as { __meterDraws: Map<string, number> })
        .__meterDraws
      draws.clear()
      // Longer than the practice voice stands still between two phrases (1.6 s).
      await new Promise((done) => setTimeout(done, 3000))
      return Object.fromEntries(draws)
    })
    // The voice moves its meter; most strips have nothing turned down.
    expect(drawn['mixing-meter-ch/13']).toBeGreaterThan(15)
    expect(drawn['mixing-meter-ch/13']).toBeLessThan(120)
    const still = await page
      .locator('canvas[data-testid^="mixing-gr-"]')
      .evaluateAll((all) => all.map((node) => node.dataset.testid ?? ''))
    expect(still.length).toBeGreaterThan(4)
    expect(still.filter((id) => !drawn[id]).length).toBeGreaterThan(
      still.length / 2,
    )
  })

  test('a watch the server refused is tried again', async ({
    page,
    request,
  }) => {
    await expect
      .poll(async () => (await streaming(request)).levels, { timeout: 15_000 })
      .toBe(false)
    let asked = 0
    await page.route('**/api/mixing/meters/ticket', (route) =>
      asked++ === 0
        ? route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'A blip' }),
          })
        : route.continue(),
    )
    await page.goto('/mixing?view=mixer')
    // Each step waits on its own state: the refusal, the retry 2 s later, then the meters.
    await expect
      .poll(() => asked, { message: 'the watch is asked for and refused' })
      .toBeGreaterThan(0)
    await expect
      .poll(() => asked, { message: 'the watch is asked again' })
      .toBeGreaterThan(1)
    await expect
      .poll(async () => (await streaming(request)).levels, { timeout: 10_000 })
      .toBe(true)
  })

  test('the Detail pane points the analyser only while something draws it', async ({
    page,
    request,
  }) => {
    await expect
      .poll(async () => (await streaming(request)).rta, { timeout: 15_000 })
      .toBe(false)
    // The strip's devices can't be read: no EQ and no analyser panel are drawn.
    await page.route(
      (url) =>
        url.pathname === '/api/mixing/params' &&
        url.searchParams.get('target') === 'channel:13',
      (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Down' }),
        }),
    )
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(page.getByTestId('mixing-detail-error')).toBeVisible()
    await expect.poll(async () => (await streaming(request)).levels).toBe(true)
    // Nothing may start: longer than pointing the analyser takes.
    await page.waitForTimeout(600)
    expect((await streaming(request)).rta).toBe(false)
  })

  test('a clip lights in red and holds until clicked', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    const light = page.getByTestId('mixing-clip-ch/13')
    await expect(light).toHaveAttribute('data-clipped', 'false')
    await expect(light).toBeDisabled()
    try {
      await write(request, 'preamp/trim', 18)
      await expect(light).toHaveAttribute('data-clipped', 'true', {
        timeout: 10_000,
      })
    } finally {
      await write(request, 'preamp/trim', 0)
    }
    // It holds after the level falls back, until the operator clears it.
    await page.waitForTimeout(500)
    await expect(light).toHaveAttribute('data-clipped', 'true')
    const [r, g, b] = (
      await light.evaluate((node) => getComputedStyle(node).backgroundColor)
    )
      .match(/\d+/g)!
      .map(Number)
    // Red in either theme: #e01e25 light, #ff3b3b dark.
    expect(r).toBeGreaterThan(200)
    expect(g).toBeLessThan(80)
    expect(b).toBeLessThan(80)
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
    // Gain reduction is drawn in red, as a console shows it.
    await expect
      .poll(() => hueInk(page, 'mixing-comp-gr', 'red'), { timeout: 10_000 })
      .toBeGreaterThan(0)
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
  test('the EQ switches its analyser between a spectrum and a spectrogram that scrolls down from the top, and remembers it', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(page.getByTestId('mixing-eq-view-spectrum')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect.poll(() => ink(page, 'mixing-eq-rta')).toBeGreaterThan(100)

    await page.getByTestId('mixing-eq-view-spectrogram').click()
    await expect(page.getByTestId('mixing-eq-rta')).toHaveCount(0)
    const shape = await spectrogramShape(page, 'mixing-eq-spectrogram')
    // A second of frames fills the top; the bottom waits for the older ones.
    expect(shape.top).toBeGreaterThan(0.9)
    expect(shape.bottom).toBe(0)
    // It scrolls down: the oldest row went down 10 of its 120 rows within 2 s.
    expect(shape.moved).toBeGreaterThanOrEqual(1 / 12)
    // On the curve's axis: the voice's notes are green, the rumble left of 25 Hz is not.
    expect(shape.notes - shape.lows).toBeGreaterThan(10)

    await page.reload()
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(
      page.getByTestId('mixing-eq-view-spectrogram'),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(() => ink(page, 'mixing-eq-spectrogram'))
      .toBeGreaterThan(100)
    await page.getByTestId('mixing-eq-view-spectrum').click()
    await expect.poll(() => ink(page, 'mixing-eq-rta')).toBeGreaterThan(100)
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
    // On a phone the Detail pane is a tab.
    await page.getByTestId('workspace-tab-detail').tap()
    const analyser = page.getByTestId('mixing-analyser')
    await analyser.scrollIntoViewIfNeeded()
    const box = await analyser.boundingBox()
    expect(box?.width).toBeLessThanOrEqual(390)
    const toggle = await page
      .getByTestId('mixing-analyser-spectrogram')
      .boundingBox()
    expect(toggle?.height).toBeGreaterThanOrEqual(44)
    // The EQ's own switch, in its title row: 44px too, and the row fits the sheet.
    const eq = page.getByTestId('mixing-device-eq')
    await eq.scrollIntoViewIfNeeded()
    const eqBox = await eq.boundingBox()
    expect(eqBox?.width).toBeLessThanOrEqual(390)
    for (const view of ['spectrum', 'spectrogram']) {
      const button = await page
        .getByTestId(`mixing-eq-view-${view}`)
        .boundingBox()
      expect(button?.height).toBeGreaterThanOrEqual(44)
      expect(button!.x + button!.width).toBeLessThanOrEqual(
        eqBox!.x + eqBox!.width,
      )
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    // The strips are on the view's tab.
    await page.getByTestId('workspace-tab-view').tap()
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
