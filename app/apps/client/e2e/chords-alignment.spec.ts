import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { expectChordsAligned } from './helpers/chord-alignment'

/**
 * Each chord stands exactly over the word it is played on (T-314), on every
 * view that draws chords: the projector and the stage screen at several sizes
 * and alignments, the control room's preview, and the slide editor. Measured
 * on the drawn letters: each chord's first letter against its word's, or
 * against the later letter it was moved to. The screen's chord look (font,
 * colour, spacing) keeps them aligned, and the editor moves a chord to a letter.
 */

const VERSE = {
  content:
    '<p>Cât de mare ești Tu, Doamne,</p><p>Sfânt și minunat în toate</p>',
  // A line break takes a word position too.
  chords: [
    { wordIndex: 0, chord: 'G' },
    { wordIndex: 2, chord: 'D' },
    { wordIndex: 4, chord: 'Em' },
    // On a later letter: "Doa-mne", played on the second syllable.
    { wordIndex: 5, chord: 'C', charIndex: 3 },
    { wordIndex: 7, chord: 'G' },
    { wordIndex: 9, chord: 'D7' },
    { wordIndex: 11, chord: 'Gsus4' },
  ],
  expected: [
    ['G', 'Cât'],
    ['D', 'mare'],
    ['Em', 'Tu,'],
    ['C', 'Doamne,', 'm'],
    ['G', 'Sfânt'],
    ['D7', 'minunat'],
    ['Gsus4', 'toate'],
  ] as Array<[string, string, string?]>,
}

/** One long line: it has to wrap, and its chords go with their words. */
const LONG = {
  content:
    '<p>Îndurarea Ta cea sfântă mă-nconjoară zi de zi și mă poartă pe aripi de har ș-a Ta iubire</p>',
  chords: [
    { wordIndex: 0, chord: 'Am' },
    { wordIndex: 4, chord: 'F', charIndex: 3 },
    { wordIndex: 9, chord: 'C' },
    { wordIndex: 14, chord: 'G' },
    { wordIndex: 17, chord: 'E7' },
  ],
  expected: [
    ['Am', 'Îndurarea'],
    ['F', 'mă-nconjoară', 'n'],
    ['C', 'mă'],
    ['G', 'har'],
    ['E7', 'iubire'],
  ] as Array<[string, string, string?]>,
}

interface Look {
  maxFontSize?: number
  alignment?: 'left' | 'center' | 'right'
  underline?: boolean
  chordStyle?: Record<string, unknown>
}

/**
 * Serves the screen with chords on and the lyrics in the given look, to this
 * page alone: the stored screen stays as it is.
 */
async function serveWithChords(page: Page, screenId: number, look: Look) {
  await page.route(`**/api/screens/${screenId}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    body.data.showChords = true
    for (const type of ['song', 'song_first_slide', 'song_last_slide']) {
      const style = body.data.contentConfigs[type]?.mainText?.style
      if (!style) continue
      if (look.maxFontSize) style.maxFontSize = look.maxFontSize
      if (look.alignment) style.alignment = look.alignment
      if (look.underline) style.underline = true
    }
    if (look.chordStyle)
      body.data.contentConfigs.song.chordStyle = look.chordStyle
    await route.fulfill({ response, json: body })
  })
}

async function createScreen(request: APIRequestContext, type: string) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E Chords ${type} ${Date.now()}`, type },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.id as number
}

async function present(
  request: APIRequestContext,
  songId: number,
  slide: number,
) {
  const response = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: slide },
  })
  expect(response.ok()).toBeTruthy()
}

/** The chorded lyrics drawn on the page: they fit their box. */
async function chordedText(page: Page) {
  const text = page.getByTestId('chorded-text').last()
  await expect(text).toBeVisible({ timeout: 15000 })
  const { inner, outer, width, box } = await text.evaluate((element) => ({
    inner: element.firstElementChild!.scrollHeight,
    outer: element.clientHeight,
    width: element.firstElementChild!.scrollWidth,
    box: element.clientWidth,
  }))
  expect(inner).toBeLessThanOrEqual(outer + 1)
  expect(width).toBeLessThanOrEqual(box + 1)
  return text
}

/** Both slides, aligned; the long one wraps onto more than one line. */
async function expectBothSlidesAligned(
  page: Page,
  request: APIRequestContext,
  songId: number,
) {
  await present(request, songId, 0)
  await expectChordsAligned(
    await chordedText(page),
    '[data-chord]',
    VERSE.expected,
  )
  await present(request, songId, 1)
  await expect(page.getByTestId('chorded-text').last()).toContainText('iubire')
  const offsets = await expectChordsAligned(
    await chordedText(page),
    '[data-chord]',
    LONG.expected,
  )
  const lines = new Set(offsets.map(({ top }) => Math.round(top)))
  expect(lines.size, 'the long line wraps').toBeGreaterThan(1)
}

test.describe('Chords over their words', () => {
  let songId = 0
  const screens: number[] = []

  test.beforeAll(async ({ request }) => {
    const response = await request.post('/api/songs', {
      data: {
        title: `E2E Chords aligned ${Date.now()}`,
        slides: [VERSE, LONG].map(({ content, chords }, sortOrder) => ({
          content,
          chords,
          sortOrder,
        })),
      },
    })
    expect(response.status()).toBe(201)
    songId = (await response.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop')
    if (songId) await request.delete(`/api/songs/${songId}`)
    for (const id of screens) await request.delete(`/api/screens/${id}`)
  })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  for (const { name, type, viewport, look } of [
    {
      name: 'the projector, full size, centred',
      type: 'primary',
      viewport: { width: 1920, height: 1080 },
      look: { underline: true },
    },
    {
      name: 'the projector, smaller window, small text, left',
      type: 'primary',
      viewport: { width: 1100, height: 620 },
      look: { maxFontSize: 56, alignment: 'left' as const },
    },
    {
      name: 'the stage screen, large text, right',
      type: 'stage',
      viewport: { width: 1600, height: 900 },
      look: { maxFontSize: 160, alignment: 'right' as const },
    },
  ]) {
    test(`on ${name}`, async ({ page, request }) => {
      const screenId = await createScreen(request, type)
      screens.push(screenId)
      await page.setViewportSize(viewport)
      await serveWithChords(page, screenId, look)
      await present(request, songId, 0)
      await page.goto(`/screen/${screenId}`)
      await expectBothSlidesAligned(page, request, songId)
      // Under each word, and not under the chords over them
      const underlined = await page
        .getByTestId('chorded-text')
        .last()
        .evaluate((text) =>
          ['[data-chord-word]', '[data-chord]'].map((part) =>
            [...text.querySelectorAll(part)].map(
              (element) => getComputedStyle(element).textDecorationLine,
            ),
          ),
        )
      const line = look.underline ? 'underline' : 'none'
      expect(new Set(underlined[0])).toEqual(new Set([line]))
      expect(new Set(underlined[1])).toEqual(new Set(['none']))
    })
  }

  test("in the control room's preview", async ({ page, request }) => {
    const { data } = await (await request.get('/api/screens')).json()
    const preview =
      data.find((s: { isPreviewScreen: boolean }) => s.isPreviewScreen) ??
      data.find((s: { type: string }) => s.type === 'primary')
    await page.setViewportSize({ width: 1440, height: 900 })
    await serveWithChords(page, preview.id, {})
    await present(request, songId, 0)
    await page.goto('/present')
    const livePreview = page.getByTestId('live-preview')
    await expect(livePreview.getByTestId('chorded-text')).toBeVisible({
      timeout: 15000,
    })
    await expectChordsAligned(livePreview, '[data-chord]', VERSE.expected)
  })

  test('in the slide editor', async ({ page }) => {
    await page.goto(`/songs/${songId}?edit=slides`)
    await page.getByTestId('stage-thumbnail').first().click()
    const toggle = page.getByTestId('slide-chords-toggle')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }
    const editor = page.getByTestId('slide-chord-editor')
    await expect(editor.getByTestId('slide-chord')).toHaveCount(7)
    await expectChordsAligned(
      editor,
      '[data-testid="slide-chord"]',
      VERSE.expected,
    )
  })
  test("in the screen's own chord look", async ({ page, request }) => {
    const screenId = await createScreen(request, 'primary')
    screens.push(screenId)
    await page.setViewportSize({ width: 1600, height: 900 })
    await serveWithChords(page, screenId, {
      chordStyle: {
        fontFamily: 'Lora',
        color: '#ff3366',
        italic: true,
        bold: false,
        spacing: 0.3,
      },
    })
    await present(request, songId, 0)
    await page.goto(`/screen/${screenId}`)
    const text = await chordedText(page)
    const chord = text.locator('[data-chord="G"]').first()
    await expect(chord).toHaveCSS('color', 'rgb(255, 51, 102)')
    await expect(chord).toHaveCSS('font-style', 'italic')
    await expect(chord).toHaveCSS('font-weight', '400')
    expect(
      await chord.evaluate((el) => getComputedStyle(el).fontFamily),
    ).toMatch(/Lora/)
    await expectChordsAligned(text, '[data-chord]', VERSE.expected)
  })

  test('moves a chord to a letter of its word in the slide editor', async ({
    page,
  }) => {
    await page.goto(`/songs/${songId}?edit=slides`)
    await page.getByTestId('stage-thumbnail').first().click()
    const toggle = page.getByTestId('slide-chords-toggle')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }
    const editor = page.getByTestId('slide-chord-editor')
    // "Sfânt" carries G on its first letter; move it to the "â".
    await editor
      .getByTestId('slide-chord-word')
      .filter({ hasText: 'Sfânt' })
      .click()
    const letters = page.getByTestId('slide-chord-letter')
    await expect(letters).toHaveText(['S', 'f', 'â', 'n', 't'])
    await expect(letters.first()).toHaveAttribute('aria-pressed', 'true')
    await letters.nth(2).click()
    await expect(letters.nth(2)).toHaveAttribute('aria-pressed', 'true')
    const expected = VERSE.expected.map((entry) =>
      entry[1] === 'Sfânt' ? (['G', 'Sfânt', 'â'] as typeof entry) : entry,
    )
    await expectChordsAligned(editor, '[data-testid="slide-chord"]', expected)
  })
})
