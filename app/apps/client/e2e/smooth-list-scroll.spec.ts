import { expect, type Locator, type Page, test } from '@playwright/test'

/**
 * When the app moves a list for the operator (a far verse from the search, the
 * next slide by keyboard), the list glides there and lands with the target in
 * a reading position; under reduced motion it jumps. Rapid presses retarget the
 * glide without stutter and end on the last press.
 */

interface Sample {
  t: number
  top: number
}

const VERSES = '[data-testid="bible-verses-scroll"]'

/** Records the scroller's scrollTop on every animation frame until stopped. */
async function startRecording(page: Page, selector: string) {
  await page.evaluate((sel) => {
    const scroller = document.querySelector<HTMLElement>(sel)
    if (!scroller) throw new Error(`no scroller ${sel}`)
    const samples: Sample[] = []
    const w = window as unknown as {
      __scrollRec: { samples: Sample[]; on: boolean }
    }
    w.__scrollRec = { samples, on: true }
    const tick = (t: number) => {
      if (!w.__scrollRec.on) return
      samples.push({ t, top: scroller.scrollTop })
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, selector)
}

async function stopRecording(page: Page): Promise<Sample[]> {
  return page.evaluate(() => {
    const w = window as unknown as {
      __scrollRec: { samples: Sample[]; on: boolean }
    }
    w.__scrollRec.on = false
    return w.__scrollRec.samples
  })
}

/** Waits until the scroller has held still for half a second. */
async function waitForScrollToSettle(page: Page, selector: string) {
  await expect
    .poll(
      () =>
        page.evaluate(async (sel) => {
          const scroller = document.querySelector<HTMLElement>(sel)
          const before = scroller?.scrollTop
          await new Promise((resolve) => setTimeout(resolve, 500))
          return scroller?.scrollTop === before
        }, selector),
      { timeout: 10000 },
    )
    .toBe(true)
}

/** Positions strictly between the first and the last sample. */
function intermediatePositions(samples: Sample[]) {
  const start = samples[0].top
  const end = samples[samples.length - 1].top
  const low = Math.min(start, end) + 1
  const high = Math.max(start, end) - 1
  return new Set(
    samples.map((s) => s.top).filter((top) => top > low && top < high),
  )
}

/** Frame timing while the list was moving. */
function frameStats(samples: Sample[]) {
  const moving = samples.filter((s, i) => i > 0 && s.top !== samples[i - 1].top)
  const first = samples.findIndex((s) => s === moving[0])
  const last = samples.findIndex((s) => s === moving[moving.length - 1])
  const window = samples.slice(Math.max(0, first - 1), last + 1)
  const deltas = window.slice(1).map((s, i) => s.t - window[i].t)
  const sorted = [...deltas].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0
  return {
    durationMs: Math.round((window.at(-1)?.t ?? 0) - (window[0]?.t ?? 0)),
    frames: deltas.length,
    medianFrameMs: Number(median.toFixed(1)),
    p95FrameMs: Number(
      (sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(1),
    ),
    maxFrameMs: Number((sorted.at(-1) ?? 0).toFixed(1)),
    longFrames: deltas.filter((d) => d > median * 1.5).length,
  }
}

function report(name: string, samples: Sample[]) {
  const stats = frameStats(samples)
  test.info().annotations.push({
    type: 'frame-timing',
    description: `${name}: ${JSON.stringify(stats)}`,
  })
  return stats
}

/** Distance from the row's centre to the scroller's centre, in px. */
async function offCentre(page: Page, row: Locator) {
  const rowBox = await row.boundingBox()
  const listBox = await page.locator(VERSES).boundingBox()
  if (!rowBox || !listBox) throw new Error('row or list not on screen')
  return Math.abs(
    rowBox.y + rowBox.height / 2 - (listBox.y + listBox.height / 2),
  )
}

async function searchReference(page: Page, reference: string) {
  const search = page.getByPlaceholder(/search|caută/i).first()
  // Typing a reference selects it in the list; Enter would present it.
  await search.fill(reference)
}

const searchedVerse = (page: Page, verse: number) =>
  page.locator(`button[data-verse="${verse}"].bg-selected`)

async function openPsalm119(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/bible')
  await page.waitForLoadState('networkidle')
  await searchReference(page, 'Psalmii 119:1')
  await expect(searchedVerse(page, 1)).toBeVisible({ timeout: 15000 })
  await waitForScrollToSettle(page, VERSES)
}

test.describe('lists glide to their target', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test('a far verse glides into the centre of the Bible list', async ({
    page,
  }) => {
    await openPsalm119(page)

    await startRecording(page, VERSES)
    await searchReference(page, 'Psalmii 119:150')
    const target = searchedVerse(page, 150)
    await expect(target).toBeVisible({ timeout: 15000 })
    await waitForScrollToSettle(page, VERSES)
    const samples = await stopRecording(page)

    expect(intermediatePositions(samples).size).toBeGreaterThanOrEqual(5)
    expect(await offCentre(page, target)).toBeLessThan(4)
    const stats = report('bible long jump (119:1 → 119:150)', samples)
    // The far part of the jump is skipped, so it never takes long.
    expect(stats.durationMs).toBeLessThan(800)
  })

  test('with reduced motion the Bible list jumps straight there', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openPsalm119(page)

    await startRecording(page, VERSES)
    await searchReference(page, 'Psalmii 119:150')
    const target = searchedVerse(page, 150)
    await expect(target).toBeVisible({ timeout: 15000 })
    await waitForScrollToSettle(page, VERSES)
    const samples = await stopRecording(page)

    expect(intermediatePositions(samples).size).toBe(0)
    expect(await offCentre(page, target)).toBeLessThan(4)
  })

  test('rapid next-verse presses end centred on the last one', async ({
    page,
  }) => {
    await openPsalm119(page)
    // The list loads the psalms around 119 too: keep to 119's own verses.
    await page
      .locator('[data-chapter-group]')
      .filter({ has: page.locator('.sticky', { hasText: / 119$/ }) })
      .locator('button[data-verse="20"]')
      .click()
    const live = page.locator('button.ring-live')
    await expect(live.locator('span.font-semibold').first()).toHaveText('20')
    await waitForScrollToSettle(page, VERSES)

    await startRecording(page, VERSES)
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(60)
    }
    await expect(live.locator('span.font-semibold').first()).toHaveText('30', {
      timeout: 10000,
    })
    await waitForScrollToSettle(page, VERSES)
    const samples = await stopRecording(page)

    // Only ever forward: a retarget never jerks the list back.
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].top).toBeGreaterThanOrEqual(samples[i - 1].top - 0.5)
    }
    expect(await offCentre(page, live)).toBeLessThan(4)
    report('bible 10 rapid next presses', samples)
  })
})

test.describe('song slides glide to the live slide', () => {
  const SLIDES = 40
  let songId: number

  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    const response = await request.post('/api/songs', {
      data: {
        title: `E2E Smooth Scroll ${Date.now()}`,
        slides: Array.from({ length: SLIDES }, (_, index) => ({
          content: `Strofa ${index + 1}\nUn rând de text\nÎncă un rând\nȘi încă unul`,
          sortOrder: index,
        })),
      },
    })
    expect(response.ok()).toBeTruthy()
    songId = (await response.json()).data.id
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  test('rapid next-slide presses glide and land on the last one', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1400, height: 900 })
    await page.goto(`/songs/${songId}`)
    await page.waitForLoadState('networkidle')
    const live = page.getByTestId('song-mode-live')
    if ((await live.getAttribute('aria-checked')) !== 'true') await live.click()
    await page.getByTestId('song-slide-0').click()
    await expect(page.getByTestId('song-slide-0')).toHaveClass(/ring-live/)

    const rail = await page.getByTestId('song-slide-0').evaluate((slide) => {
      let node = slide.parentElement
      while (node && getComputedStyle(node).overflowY !== 'auto') {
        node = node.parentElement
      }
      node?.setAttribute('data-e2e-slide-rail', '')
      return Boolean(node)
    })
    expect(rail).toBe(true)
    const RAIL = '[data-e2e-slide-rail]'

    await startRecording(page, RAIL)
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(60)
    }
    const last = page.getByTestId('song-slide-12')
    await expect(last).toHaveClass(/ring-live/, { timeout: 10000 })
    await waitForScrollToSettle(page, RAIL)
    const samples = await stopRecording(page)

    expect(intermediatePositions(samples).size).toBeGreaterThanOrEqual(5)
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].top).toBeGreaterThanOrEqual(samples[i - 1].top - 0.5)
    }
    await expect(last).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('song-slide-13')).toBeInViewport()
    report('song 12 rapid next presses', samples)
  })
})
