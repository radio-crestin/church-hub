import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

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
})
