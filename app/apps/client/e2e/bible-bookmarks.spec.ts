import { expect, type Page, test } from '@playwright/test'

import { openActionsMenu } from './helpers/actions-menu'

/**
 * Bible bookmarks: the list itself, and moving it in and out as text.
 *
 * Serial, because every test here writes to the one global bookmark list.
 */
test.describe('Bible bookmarks', () => {
  test.describe.configure({ mode: 'serial' })

  /** Empties the list so a test starts from a known state. */
  async function clearBookmarks(page: Page) {
    await page.request.delete('/api/bible-bookmarks').catch(() => {})
  }

  /** Import is a seldom-used action, so it waits under the header's "More". */
  async function openImport(page: Page) {
    const menu = await openActionsMenu(page, 'bible-bookmarks-header-more')
    await menu.getByTestId('bible-bookmarks-import-menu').click()
  }

  /** Opens /bible with the Marcaje panel already expanded. */
  async function openBibleWithBookmarks(page: Page) {
    await page.goto('/')
    await page.evaluate(() => {
      localStorage.setItem('bible:bookmarks-open', 'true')
    })
    await page.goto('/bible')
    await expect(page.getByTestId('bible-bookmarks-panel')).toBeVisible({
      timeout: 15000,
    })
  }

  /**
   * Walks the reader down to a verse. The header toggle stays disabled until a
   * verse is actually in focus, so that is what we wait on.
   */
  async function selectVerse(page: Page, book: string, chapter: string) {
    await page.getByRole('button', { name: book, exact: true }).click()
    await page.getByRole('button', { name: chapter, exact: true }).click()

    // Verse rows carry the verse number followed by its text.
    await page
      .locator('main button')
      .filter({ hasText: /^\d+\D/ })
      .first()
      .click()

    await expect(page.getByTestId('bible-bookmark-toggle')).toBeEnabled({
      timeout: 10000,
    })
  }

  test.beforeEach(async ({ page }) => {
    await clearBookmarks(page)
    // A verse left on screen by an earlier test would be live in the
    // chapters the tests open.
    await page.request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/bible-bookmarks').catch(() => {})
  })

  test('the header toggle bookmarks a verse; import adds pasted references, reports bad lines and closes when all land', async ({
    page,
  }) => {
    await test.step('the header toggle bookmarks the verse in focus and clears it again', async () => {
      await openBibleWithBookmarks(page)
      await selectVerse(page, 'Ioan', '3')

      // The toggle sits in the page header, next to the actions menu.
      const toggle = page.getByTestId('bible-bookmark-toggle')

      await expect(toggle).toHaveAttribute('aria-pressed', 'false')
      await toggle.click()

      await expect(toggle).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('bible-bookmark-item')).toHaveCount(1)

      // Turning it off again empties the list, so a second press cannot leave a
      // stray duplicate behind.
      await toggle.click()

      await expect(toggle).toHaveAttribute('aria-pressed', 'false')
      await expect(page.getByTestId('bible-bookmark-item')).toHaveCount(0)
    })
    await test.step('import turns pasted references into bookmarks and reports bad lines', async () => {
      await clearBookmarks(page)
      await openBibleWithBookmarks(page)

      await openImport(page)
      await page
        .getByTestId('bible-bookmarks-import-textarea')
        .fill(
          [
            '--- Chemare ---',
            'Psalmi 23:1-2',
            'Cartea Inventata 1:1',
            'Ioan 3',
          ].join('\n'),
        )
      await page.getByTestId('bible-bookmarks-import-confirm').click()

      // The range expands to one bookmark per verse, and the heading becomes a
      // note row.
      await expect(page.getByTestId('bible-bookmark-item')).toHaveCount(2)
      await expect(page.getByTestId('bible-bookmark-note')).toHaveCount(1)

      // Unusable lines are reported with their line number rather than dropped,
      // and the modal stays open so they can be corrected.
      const errors = page.getByTestId('bible-bookmarks-import-errors')
      await expect(errors).toBeVisible()
      await expect(errors).toContainText('3')
      await expect(errors).toContainText('Cartea Inventata 1:1')
      await expect(errors).toContainText('4')
      await expect(errors).toContainText('Ioan 3')
    })
    await test.step('import closes itself when every line lands', async () => {
      await clearBookmarks(page)
      await openBibleWithBookmarks(page)

      await openImport(page)
      await page
        .getByTestId('bible-bookmarks-import-textarea')
        .fill('Ioan 3:16\nPsalmi 23:1')
      await page.getByTestId('bible-bookmarks-import-confirm').click()

      await expect(
        page.getByTestId('bible-bookmarks-import-modal'),
      ).toBeHidden()
      await expect(page.getByTestId('bible-bookmark-item')).toHaveCount(2)
    })
  })

  test('bookmarks export and import back, refuse chapter-only references, and keep the highlighting drawn on a verse', async ({
    request,
  }) => {
    await test.step('bookmarks export as text and Markdown and import back; a chapter-only reference is refused, a translation can be named', async () => {
      await test.step('exported text imports back to the same list', async () => {
        await request.post('/api/bible-bookmarks/import', {
          data: {
            text: ['--- Chemare ---', 'Ioan 3:16-17', 'Psalmi 23:1'].join('\n'),
          },
        })

        const exported = await (
          await request.get('/api/bible-bookmarks/export')
        ).json()
        expect(exported.data).toBeTruthy()

        const before = await (await request.get('/api/bible-bookmarks')).json()

        await request.delete('/api/bible-bookmarks')
        const reimport = await (
          await request.post('/api/bible-bookmarks/import', {
            data: { text: exported.data },
          })
        ).json()

        // Nothing is lost or mangled on the way out and back in.
        expect(reimport.data.errors).toEqual([])
        expect(reimport.data.imported).toBe(before.data.length)

        const after = await (await request.get('/api/bible-bookmarks')).json()
        expect(
          after.data.map((b: { reference: string }) => b.reference),
        ).toEqual(before.data.map((b: { reference: string }) => b.reference))

        const reexported = await (
          await request.get('/api/bible-bookmarks/export')
        ).json()
        expect(reexported.data).toBe(exported.data)
      })
      await test.step('a chapter-only reference is refused rather than expanded', async () => {
        await request.delete('/api/bible-bookmarks')
        const result = await (
          await request.post('/api/bible-bookmarks/import', {
            data: { text: 'Ioan 3' },
          })
        ).json()

        expect(result.data.imported).toBe(0)
        expect(result.data.errors).toHaveLength(1)
        expect(result.data.errors[0].reason).toBe('verse_required')
      })
      await test.step('a reference can name its own translation', async () => {
        await request.delete('/api/bible-bookmarks')
        const translations = await (
          await request.get('/api/bible/translations')
        ).json()
        const english = translations.data.find(
          (t: { language: string }) => t.language === 'en',
        )
        expect(english, 'the seeded English translation').toBeTruthy()

        const result = await (
          await request.post('/api/bible-bookmarks/import', {
            data: { text: `John 3:16 - ${english.abbreviation}` },
          })
        ).json()

        expect(result.data.imported).toBe(1)

        const list = await (await request.get('/api/bible-bookmarks')).json()
        expect(list.data[0].translationAbbreviation).toBe(english.abbreviation)
      })
      await test.step('the Markdown export keeps every style and imports back to it', async () => {
        await request.delete('/api/bible-bookmarks')
        const search = await (
          await request.get('/api/bible/search?q=Ioan%203:16')
        ).json()
        const verse = search.data.results[0]
        const at = (words: string) => {
          const start = verse.text.indexOf(words)
          return { start, end: start + words.length }
        }

        await request.post('/api/bible-bookmark-notes', {
          data: { content: 'Chemare' },
        })
        await request.post('/api/bible-bookmarks', {
          data: {
            verseId: verse.id,
            styleRanges: [
              { id: 'h', ...at('Dumnezeu'), highlight: '#FFFF00' },
              { id: 'u', ...at('lumea'), underline: true },
              {
                id: 'c',
                ...at('atât'),
                underline: true,
                underlineColor: '#ff453a',
              },
              { id: 'b', ...at('singurul'), bold: true },
            ],
          },
        })

        const exported = (
          await (await request.get('/api/bible-bookmarks/export')).json()
        ).data as string

        expect(exported).toContain('> Chemare')
        expect(exported).toMatch(/^## Ioan 3:16 - \S+$/m)
        expect(exported).toContain('<mark>Dumnezeu</mark> <u>lumea</u>')
        expect(exported).toContain('**singurul**')
        expect(exported).toContain(
          '<u style="text-decoration-color: #FF453A">atât</u>',
        )

        const before = (
          await (await request.get('/api/bible-bookmarks')).json()
        ).data[0].styleRanges

        await request.delete('/api/bible-bookmarks')
        const reimport = await (
          await request.post('/api/bible-bookmarks/import', {
            data: { text: exported },
          })
        ).json()
        expect(reimport.data.errors).toEqual([])

        const after = (await (await request.get('/api/bible-bookmarks')).json())
          .data[0].styleRanges
        const strip = (ranges: Array<Record<string, unknown>>) =>
          ranges.map(({ id: _id, ...range }) => range)
        expect(strip(after)).toEqual(strip(before))

        const reexported = (
          await (await request.get('/api/bible-bookmarks/export')).json()
        ).data
        expect(reexported).toBe(exported)
      })
      await test.step('styled text that is not the verse imports the verse unstyled', async () => {
        await request.delete('/api/bible-bookmarks')
        const result = await (
          await request.post('/api/bible-bookmarks/import', {
            data: { text: '## Ioan 3:16\n\nUn alt **text**' },
          })
        ).json()

        expect(result.data.imported).toBe(1)
        expect(result.data.errors).toEqual([
          { line: 3, content: 'Un alt **text**', reason: 'text_mismatch' },
        ])

        const list = await (await request.get('/api/bible-bookmarks')).json()
        expect(list.data[0].styleRanges).toEqual([])
      })
    })
    await test.step('a bookmark keeps the highlighting drawn on its verse, or reports none, and puts it back on the live slide', async () => {
      await request.delete('/api/bible-bookmarks')
      await test.step('a bookmark keeps the highlighting drawn on the verse', async () => {
        const search = await (
          await request.get('/api/bible/search?q=Ioan%203:16')
        ).json()
        const verse = search.data.results[0]
        expect(verse).toBeTruthy()

        await request.post('/api/bible-bookmarks', {
          data: {
            verseId: verse.id,
            styleRanges: [
              { id: 'h1', start: 0, end: 8, highlight: '#FFFF00' },
              { id: 'h2', start: 8, end: 12, underline: true },
              // Offsets past the end of this verse belong to some other slide and
              // must not be stored.
              { id: 'stale', start: 5000, end: 5100, bold: true },
            ],
          },
        })

        const list = await (await request.get('/api/bible-bookmarks')).json()
        const saved = list.data[0]

        // Stored as standard Markdown; the space the highlight ran over is moved
        // outside the marker so every Markdown reader sees it
        expect(
          saved.markdown.startsWith('<mark>Fiindcă</mark> <u>atât</u>'),
        ).toBe(true)
        expect(saved.styleRanges).toHaveLength(2)
        expect(saved.styleRanges[0]).toMatchObject({
          start: 0,
          end: 7,
          highlight: '#FFFF00',
        })
        expect(saved.styleRanges[1]).toMatchObject({
          start: 8,
          end: 12,
          underline: true,
        })
        // The offsets still point at the words they were drawn over.
        expect(saved.text.slice(0, 7)).toBe('Fiindcă')
        expect(saved.text.slice(8, 12)).toBe('atât')
      })
      await test.step('a bookmark saved without highlighting reports none', async () => {
        await request.delete('/api/bible-bookmarks')
        await request.post('/api/bible-bookmarks/import', {
          data: { text: 'Ioan 3:16' },
        })

        const list = await (await request.get('/api/bible-bookmarks')).json()
        expect(list.data[0].styleRanges).toEqual([])
      })
      await test.step('saved highlighting can be put back on the live slide', async () => {
        await request.delete('/api/bible-bookmarks')
        const ranges = [{ id: 'r1', start: 0, end: 4, highlight: '#FFFF00' }]

        await request.put('/api/presentation/highlights', { data: { ranges } })
        const applied = await (
          await request.get('/api/presentation/highlights')
        ).json()
        expect(applied.data).toHaveLength(1)
        expect(applied.data[0]).toMatchObject({
          id: 'r1',
          highlight: '#FFFF00',
        })

        // An empty set clears them, so a verse with no saved marking does not
        // inherit the previous slide's.
        await request.put('/api/presentation/highlights', {
          data: { ranges: [] },
        })
        const cleared = await (
          await request.get('/api/presentation/highlights')
        ).json()
        expect(cleared.data).toEqual([])
      })
    })
  })
})
