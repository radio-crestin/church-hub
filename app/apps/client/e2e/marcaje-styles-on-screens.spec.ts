import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { label } from './helpers/background-media'

/** An underline as drawn, in em of the text it is under. */
interface DrawnLine {
  thickness: number
  /** From the baseline to the bottom of the line. */
  bottom: number
  skipInk: string
  /** How thick the font draws an "l", measured on a canvas. */
  stroke: number
  /** From the baseline to the top of an "Î" on the row below. */
  rowBelow: number
}

/** The first visible underlined text inside `root`. */
async function drawnLine(page: Page, root: string): Promise<DrawnLine> {
  const read = () =>
    page.evaluate(async (selector) => {
      await document.fonts.ready
      const element = [
        ...document.querySelectorAll<HTMLElement>(`${selector} *`),
      ].find(
        (candidate) =>
          getComputedStyle(candidate).textDecorationLine === 'underline' &&
          candidate.closest('[aria-hidden="true"]') === null &&
          candidate.checkVisibility({ visibilityProperty: true }) &&
          candidate.innerText.trim() !== '',
      )
      if (!element) return null
      const css = getComputedStyle(element)
      const size = Number.parseFloat(css.fontSize)
      const em = (length: string) => Number.parseFloat(length) / size

      const SAMPLE = 400
      const canvas = document.createElement('canvas')
      canvas.width = SAMPLE
      canvas.height = SAMPLE * 2
      const context = canvas.getContext('2d')!
      context.font = `${css.fontWeight} ${SAMPLE}px ${css.fontFamily}`
      context.fillText('l', SAMPLE / 4, SAMPLE)
      const row = context.getImageData(0, SAMPLE * 0.7, SAMPLE, 1).data
      let stroke = 0
      for (let i = 3; i < row.length; i += 4) stroke += row[i] / 255

      return {
        thickness: em(css.textDecorationThickness),
        bottom: em(css.textUnderlineOffset) + em(css.textDecorationThickness),
        skipInk: css.textDecorationSkipInk,
        stroke: stroke / SAMPLE,
        rowBelow:
          em(css.lineHeight) -
          context.measureText('Î').actualBoundingBoxAscent / SAMPLE,
      }
    }, root)
  await expect.poll(read, { timeout: 15000 }).not.toBeNull()
  return (await read())!
}

/**
 * Marcaje styles are anchored to the verse text, not to what a screen draws
 * around it: a screen that puts the reference in front of the verse marks the
 * same words as one that does not.
 *
 * Serial: these tests drive the one global presentation state.
 */
test.describe('Marcaje styles on every screen', () => {
  test.describe.configure({ mode: 'serial' })

  interface Screen {
    id: number
    type: string
    isPreviewScreen: boolean
    sortOrder: number
  }

  interface Verse {
    id: number
    text: string
    reference: string
    bookName: string
    bookCode: string
    bookId: number
    chapter: number
    verse: number
    translationId: number
  }

  async function john316(request: APIRequestContext): Promise<Verse> {
    const search = await (
      await request.get('/api/bible/search?q=Ioan%203:16')
    ).json()
    return search.data.results[0]
  }

  async function present(request: APIRequestContext, verse: Verse) {
    const response = await request.post('/api/presentation/temporary-bible', {
      data: {
        verseId: verse.id,
        reference: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
        text: verse.text,
        translationAbbreviation: 'RCCV',
        bookName: verse.bookName,
        translationId: verse.translationId,
        bookId: verse.bookId,
        bookCode: verse.bookCode,
        chapter: verse.chapter,
        currentVerseIndex: verse.verse - 1,
      },
    })
    expect(response.ok()).toBeTruthy()
  }

  async function screens(request: APIRequestContext): Promise<Screen[]> {
    return (await (await request.get('/api/screens')).json()).data
  }

  /** Serves the screen with the reference put in front of the verse. */
  async function prependReferenceOn(page: Page, screenId: number) {
    await page.route(`**/api/screens/${screenId}`, async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      const response = await route.fetch()
      const body = await response.json()
      body.data.contentConfigs.bible.includeReferenceInContent = true
      await route.fulfill({ response, json: body })
    })
  }

  /** Serves every screen with its verses and lyrics styled so. */
  async function styleTextsOn(
    page: Page,
    style: { underline: boolean; bold: boolean },
  ) {
    await page.route(/\/api\/screens\/\d+$/, async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      const response = await route.fetch()
      const body = await response.json()
      const { bible, song } = body.data.contentConfigs
      Object.assign(bible.contentText.style, style)
      Object.assign(song.mainText.style, style)
      await route.fulfill({ response, json: body })
    })
  }

  test.beforeEach(async ({ request }) => {
    await request.put('/api/presentation/highlights', { data: { ranges: [] } })
  })

  test.afterAll(async ({ request }) => {
    await request.put('/api/presentation/highlights', { data: { ranges: [] } })
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test('a screen that puts the reference first underlines the same word', async ({
    page,
    request,
  }) => {
    const verse = await john316(request)
    await present(request, verse)
    const start = verse.text.indexOf('lumea')
    await request.put('/api/presentation/highlights', {
      data: {
        ranges: [{ id: 'u', start, end: start + 5, underline: true }],
      },
    })

    const livestream = (await screens(request)).find(
      (screen) => screen.type === 'livestream',
    )
    expect(livestream, 'the default live stream screen exists').toBeTruthy()

    await prependReferenceOn(page, livestream!.id)
    await page.goto(`/screen/${livestream!.id}`)
    // The live stream screen draws "(Ioan 3:16) Fiindcă ..."
    await expect(page.locator('[data-style-anchor]:visible')).toContainText(
      'Ioan 3:16',
      { timeout: 15000 },
    )
    await expect(page.locator('u:visible')).toHaveText('lumea', {
      timeout: 15000,
    })
  })

  for (const bold of [false, true]) {
    const letters = bold ? 'bold' : 'normal'
    test(`the underline is as thick as ${letters} letters, on every screen and by hand`, async ({
      page,
      request,
    }) => {
      const verse = await john316(request)
      await present(request, verse)
      const screen = (await screens(request)).find((s) => s.type === 'primary')!

      await styleTextsOn(page, { underline: true, bold })
      await page.goto(`/screen/${screen.id}`)
      const projected = await drawnLine(page, 'body')
      expect(projected.thickness / projected.stroke).toBeGreaterThan(0.8)
      expect(projected.thickness / projected.stroke).toBeLessThan(1.3)
      // ș and ț keep their commas, and the row below its hats
      expect(projected.skipInk).toBe('auto')
      expect(projected.bottom).toBeLessThan(projected.rowBelow)

      await page.goto('/present')
      const previewed = await drawnLine(page, '[data-testid="live-preview"]')
      expect(previewed.thickness).toBeCloseTo(projected.thickness, 2)
      expect(previewed.bottom).toBeCloseTo(projected.bottom, 2)

      await page.goto(`/settings/screens?screen=${screen.id}`)
      await page
        .locator(`[data-testid="screen-card"][data-screen-id="${screen.id}"]`)
        .getByRole('button', {
          name: label('settings', 'sections.screens.actions.edit'),
        })
        .first()
        .click()
      await expect(page.getByTestId('screen-editor-save')).toBeVisible()
      const edited = await drawnLine(page, 'div.fixed.inset-0')
      expect(edited.thickness).toBeCloseTo(projected.thickness, 2)
      expect(edited.bottom).toBeCloseTo(projected.bottom, 2)

      const start = verse.text.indexOf('lumea')
      await request.put('/api/presentation/highlights', {
        data: { ranges: [{ id: 'u', start, end: start + 5, underline: true }] },
      })
      await page.unroute(/\/api\/screens\/\d+$/)
      await styleTextsOn(page, { underline: false, bold })
      await page.goto(`/screen/${screen.id}`)
      await expect(page.locator('u:visible')).toHaveText('lumea', {
        timeout: 15000,
      })
      const byHand = await drawnLine(page, 'body')
      expect(byHand.thickness).toBeCloseTo(projected.thickness, 2)
      expect(byHand.bottom).toBeCloseTo(projected.bottom, 2)
    })
  }
})
