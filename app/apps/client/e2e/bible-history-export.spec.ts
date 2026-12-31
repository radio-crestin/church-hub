import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

/**
 * Bible history export: the download button offers two scopes — the last
 * session, or the entire history — and each writes a schedule text file.
 * And, as it is kept for years (T-481): showing a verse and clearing it.
 *
 * Serial, because every test here writes to the one global history list.
 */
test.describe('Bible history export', () => {
  test.describe.configure({ mode: 'serial' })

  const VERSES = [
    {
      verseId: 900001,
      reference: 'Ioan 3:16 - VDCC',
      text: 'Fiindca atat de mult a iubit Dumnezeu lumea',
      translationAbbreviation: 'VDCC',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      chapter: 3,
      verse: 16,
    },
    {
      verseId: 900002,
      reference: 'Psalmi 23:1 - VDCC',
      text: 'Domnul este Pastorul meu',
      translationAbbreviation: 'VDCC',
      bookName: 'Psalmi',
      translationId: 1,
      bookId: 19,
      chapter: 23,
      verse: 1,
    },
  ]

  /** Empties the history, then adds the two verses above. */
  async function seedHistory(page: Page) {
    await page.request.delete('/api/bible-history').catch(() => {})
    for (const verse of VERSES) {
      await page.request.post('/api/bible-history', { data: verse })
    }
  }

  /** Opens /bible with the Istoric panel already expanded. */
  async function openBibleWithHistory(page: Page) {
    await page.goto('/')
    await page.evaluate(() => {
      localStorage.setItem('bible:history-open', 'true')
    })
    await page.goto('/bible')
    await expect(page.getByTestId('bible-history-export')).toBeVisible({
      timeout: 15000,
    })
  }

  /** Clicks a menu entry and returns the text of the file it downloads. */
  async function exportAndRead(page: Page, testId: string) {
    const downloadPromise = page.waitForEvent('download')
    await page.getByTestId(testId).click()
    const download = await downloadPromise
    const path = await download.path()
    return {
      filename: download.suggestedFilename(),
      content: await readFile(path, 'utf8'),
    }
  }

  test.beforeEach(async ({ page }) => {
    await seedHistory(page)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await request.delete('/api/bible-history').catch(() => {})
  })

  test('the history exports in full or its last session, with verse counts, and offers nothing once cleared', async ({
    page,
  }) => {
    await test.step('the export button offers both scopes with their verse counts', async () => {
      await openBibleWithHistory(page)

      const trigger = page.getByTestId('bible-history-export')
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')

      await trigger.click()

      const menu = page.getByTestId('bible-history-export-menu')
      await expect(menu).toBeVisible()
      // Both verses were just added, so both scopes cover the same two verses.
      await expect(
        page.getByTestId('bible-history-export-session'),
      ).toContainText('2')
      await expect(page.getByTestId('bible-history-export-all')).toContainText(
        '2',
      )

      // Escape puts the menu away again.
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })
    await test.step('exporting the entire history downloads every verse as a schedule', async () => {
      await seedHistory(page)
      await openBibleWithHistory(page)
      await page.getByTestId('bible-history-export').click()

      const { filename, content } = await exportAndRead(
        page,
        'bible-history-export-all',
      )

      expect(filename).toMatch(
        /^bible-history-\d{4}-\d{2}-\d{2}\.schedule\.txt$/,
      )
      // References lose their translation suffix so the schedule parser reads
      // them, and each verse's text follows as a comment.
      expect(content).toContain('Ioan 3:16 [V]')
      expect(content).toContain('Psalmi 23:1 [V]')
      expect(content).toContain('# Domnul este Pastorul meu')
      expect(content).not.toContain('Ioan 3:16 - VDCC [V]')

      // The menu closes once a scope is picked.
      await expect(page.getByTestId('bible-history-export-menu')).toBeHidden()
    })
    await test.step('exporting the last session downloads its own file', async () => {
      await seedHistory(page)
      await openBibleWithHistory(page)
      await page.getByTestId('bible-history-export').click()

      const { filename, content } = await exportAndRead(
        page,
        'bible-history-export-session',
      )

      expect(filename).toMatch(
        /^bible-history-session-\d{4}-\d{2}-\d{2}\.schedule\.txt$/,
      )
      // Everything was added moments ago, so the session holds both verses.
      expect(content).toContain('Ioan 3:16 [V]')
      expect(content).toContain('Psalmi 23:1 [V]')
    })
    await test.step('the menu offers nothing to export once the history is cleared', async () => {
      await seedHistory(page)
      await openBibleWithHistory(page)

      await page.request.delete('/api/bible-history')
      await page.reload()

      // With an empty history the header drops its actions entirely.
      await expect(page.getByTestId('bible-history-export')).toBeHidden({
        timeout: 15000,
      })
    })
  })

  test('a verse shown again goes on top without the whole history being read again, and Clear asks first', async ({
    page,
  }) => {
    await openBibleWithHistory(page)
    const items = page.getByTestId('bible-history-item')
    await expect(items).toHaveCount(2)
    await expect(items.first()).toContainText('Psalmi 23:1')

    await test.step('a verse shown again', async () => {
      const reads: string[] = []
      page.on('request', (request) => {
        if (
          request.method() === 'GET' &&
          new URL(request.url()).pathname === '/api/bible-history'
        )
          reads.push(request.url())
      })
      await items.last().dblclick()
      await expect(items.first()).toContainText('Ioan 3:16')
      expect(reads).toEqual([])
      const saved = await (await page.request.get('/api/bible-history')).json()
      expect(await items.count()).toBe(saved.data.length)
    })
    await test.step('what another device showed or cleared comes with the next verse shown', async () => {
      const other = { ...VERSES[0], reference: 'Ioan 3:18 - VDCC', verse: 18 }
      await page.request.post('/api/bible-history', { data: other })
      await items.last().dblclick()
      await expect(items.filter({ hasText: 'Ioan 3:18' })).toBeVisible()

      await page.request.delete('/api/bible-history')
      await items.last().dblclick()
      await expect(items).toHaveCount(1)
    })
    await test.step('a verse kept from before its Bible was installed again still shows', async () => {
      await page.request.post('/api/presentation/clear-temporary')
      await page.request.post('/api/bible-history', {
        data: { ...VERSES[0], bookId: 987_654, translationId: 98 },
      })
      await page.reload()
      await items.filter({ hasText: 'Ioan 3:16' }).first().dblclick()
      await expect
        .poll(async () => {
          const state = await page.request.get('/api/presentation/state')
          const content = (await state.json()).data.temporaryContent?.data
          return content && `${content.bookName} ${content.chapter}`
        })
        .toBe('Ioan 3')
    })
    await test.step('Clear asks first, and leaves everything on Cancel', async () => {
      const count = await items.count()
      const clear = page.getByRole('button', { name: 'Șterge istoricul' })
      const question = page.getByTestId('bible-history-clear-confirm')
      await clear.first().click()
      await question.getByRole('button', { name: 'Anulează' }).click()
      await expect(question).toBeHidden()
      await page.reload()
      await expect(items).toHaveCount(count)

      await clear.first().click()
      await question.getByRole('button', { name: 'Șterge istoricul' }).click()
      await expect(items).toHaveCount(0)
      const saved = await (await page.request.get('/api/bible-history')).json()
      expect(saved.data).toEqual([])
    })
  })

  test('on a phone the history opens at its top from the middle of a chapter, its days in the language of the app', async ({
    page,
  }) => {
    for (let verse = 1; verse <= 40; verse++) {
      await page.request.post('/api/bible-history', {
        data: { ...VERSES[0], reference: `Ioan 1:${verse}`, chapter: 1, verse },
      })
    }
    const inDays = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
    await page.clock.setSystemTime(inDays)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/bible?book=43&bookName=Ioan&chapter=3')
    const last = page
      .getByTestId('bible-verses-scroll')
      .getByText('mânia lui Dumnezeu')
    // A turn of the wheel takes the scroll over: until then the app may put the
    // chapter back at its start. The short limit only says when to scroll again.
    await expect(async () => {
      await last.hover()
      await page.mouse.wheel(0, 1)
      await expect(last).toBeInViewport({ timeout: 1000 })
    }).toPass()

    await page.getByTestId('workspace-tab-history').click()
    await expect(
      page.getByRole('button', { name: 'Șterge istoricul' }).first(),
    ).toBeInViewport()
    const day = new Date().toLocaleDateString('ro', { month: 'long' })
    await expect(
      page.getByTestId('workspace-panel-history').getByText(day).first(),
    ).toBeVisible()
  })
})
