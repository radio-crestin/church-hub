import { expect, type Page, test } from '@playwright/test'

/**
 * Helper: perform a text search and wait for results to appear.
 * In CI, the Bible FTS index is rebuilt asynchronously after server start,
 * so we retry the search if it initially returns no results.
 */
async function searchBible(page: Page, query: string) {
  const searchInput = page.getByPlaceholder(/search|caută/i).first()
  await expect(searchInput).toBeVisible({ timeout: 5000 })

  const resultsCountLocator = page.locator(
    'text=/\\d+ (de )?(versete? găsite?|verses? found)/i',
  )

  // Retry search up to 3 times — FTS index may still be building in CI
  for (let attempt = 0; attempt < 3; attempt++) {
    await searchInput.fill(query)
    await page.keyboard.press('Enter')

    try {
      await expect(resultsCountLocator).toBeVisible({ timeout: 15000 })
      return searchInput
    } catch {
      if (attempt === 2)
        throw new Error('Bible search returned no results after 3 attempts')
      // Clear search and retry — FTS index may not be ready yet
      await searchInput.fill('')
      await page.waitForTimeout(3000)
    }
  }

  return searchInput
}

test.describe('Bible Feature', () => {
  // These tests drive the SINGLE global presentation state on the server (the
  // /bible page mirrors every `presentation_state` broadcast, by design — so
  // multiple operator devices stay in sync). Run serially so the chapter-
  // boundary navigation tests don't get their presented verse stomped by a
  // sibling test presenting a different book/verse on a parallel worker.
  // Matches the existing pattern in presenter-remote / settings-logs /
  // divider-persistence specs.
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }) => {
    // Reset the shared global presentation state so a previous serial test's
    // presented verse can't leak into this one and corrupt the /bible sync.
    await page.request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test('clicking second search result selects the correct verse', async ({
    page,
  }) => {
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    await searchBible(page, 'Isus a zis')

    // Get all search result buttons
    const results = page.locator('button.w-full.text-left.px-3.py-2')
    const resultCount = await results.count()
    expect(resultCount).toBeGreaterThanOrEqual(2)

    // Parse the second result's reference to know what verse to expect
    const secondResult = results.nth(1)
    const referenceText = await secondResult
      .getByTestId('bible-search-result-reference')
      .first()
      .textContent()
    const refMatch = referenceText?.match(/(\d+):(\d+)/)
    expect(refMatch).toBeTruthy()
    const expectedVerse = parseInt(refMatch![2], 10)

    // Ensure the element is settled and click it
    await secondResult.scrollIntoViewIfNeeded()

    // Use page.mouse.click with explicit coordinates for React compatibility
    const box = await secondResult.boundingBox()
    expect(box).toBeTruthy()
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)

    // Wait for verse list to show (search results disappear, verse list appears)
    const highlightedVerse = page.locator('button[data-verse].bg-selected')
    await expect(highlightedVerse).toBeVisible({ timeout: 10000 })

    // The highlighted verse number must match the clicked search result
    const highlightedVerseNumber = await highlightedVerse
      .locator('span.font-semibold')
      .first()
      .textContent()
    expect(parseInt(highlightedVerseNumber!, 10)).toBe(expectedVerse)
  })

  test('keyboard Enter selects the focused search result, not the first', async ({
    page,
  }) => {
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    const searchInput = await searchBible(page, 'Isus a zis')

    // Get search results
    const results = page.locator('button.w-full.text-left.px-3.py-2')
    expect(await results.count()).toBeGreaterThanOrEqual(2)

    // Get expected verse from the second result
    const secondResultRef = await results
      .nth(1)
      .getByTestId('bible-search-result-reference')
      .first()
      .textContent()
    const refMatch = secondResultRef?.match(/(\d+):(\d+)/)
    expect(refMatch).toBeTruthy()
    const expectedVerse = parseInt(refMatch![2], 10)

    // Navigate to the second result using keyboard
    await searchInput.focus()
    await page.keyboard.press('ArrowDown') // focus result 0
    await page.keyboard.press('ArrowDown') // focus result 1

    // Press Enter to select
    await page.keyboard.press('Enter')

    // Wait for the verse list with highlighted verse to appear
    const highlightedVerse = page.locator('button[data-verse].bg-selected')
    await expect(highlightedVerse).toBeVisible({ timeout: 10000 })

    // The highlighted verse must match the SECOND result, not the first
    const highlightedVerseNumber = await highlightedVerse
      .locator('span.font-semibold')
      .first()
      .textContent()
    expect(parseInt(highlightedVerseNumber!, 10)).toBe(expectedVerse)
  })

  test('search result selection works after viewing a chapter', async ({
    page,
  }) => {
    // Navigate to a chapter first to set pre-search state at verses level
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    // Click on Geneza (Genesis) to navigate to chapters
    const genesisButton = page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
    await expect(genesisButton).toBeVisible({ timeout: 5000 })
    await genesisButton.click()

    // Click chapter 1
    const chapter1 = page.getByRole('button', { name: /^1$/ }).first()
    await expect(chapter1).toBeVisible({ timeout: 5000 })
    await chapter1.click()

    // Wait for verse buttons to load in the navigation panel
    await expect(
      page.locator('.space-y-1 button.w-full.text-left').first(),
    ).toBeVisible({
      timeout: 10000,
    })

    // Now search for text
    await searchBible(page, 'Isus a zis')

    // Get all search result buttons
    const results = page.locator('button.w-full.text-left.px-3.py-2')
    const resultCount = await results.count()
    expect(resultCount).toBeGreaterThanOrEqual(2)

    // Parse the second result's reference
    const secondResult = results.nth(1)
    const referenceText = await secondResult
      .getByTestId('bible-search-result-reference')
      .first()
      .textContent()
    const refMatch = referenceText?.match(/(\d+):(\d+)/)
    expect(refMatch).toBeTruthy()
    const expectedChapter = parseInt(refMatch![1], 10)
    const expectedVerse = parseInt(refMatch![2], 10)

    // Click the second result
    await secondResult.scrollIntoViewIfNeeded()
    const box = await secondResult.boundingBox()
    expect(box).toBeTruthy()
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)

    // Wait for verse list with highlighted verse (not search results)
    const highlightedVerse = page.locator('button[data-verse].bg-selected')
    await expect(highlightedVerse).toBeVisible({ timeout: 10000 })

    // Verify the correct verse is highlighted (not the pre-search chapter's verse)
    const highlightedVerseNumber = await highlightedVerse
      .locator('span.font-semibold')
      .first()
      .textContent()
    expect(parseInt(highlightedVerseNumber!, 10)).toBe(expectedVerse)

    // Verify we navigated to the correct chapter (not restored to Genesis 1)
    // The URL should contain the expected chapter
    await expect(page).toHaveURL(new RegExp(`chapter=${expectedChapter}`))
  })

  test('search mid-chapter then navigate to boundary does not snap back', async ({
    page,
  }) => {
    // This test makes many sequential server round-trips (search, present, four
    // arrow steps, a boundary cross). Each is a WebSocket/HTTP round-trip that
    // can be slow while the server is busy, so triple the default timeout.
    test.slow()
    // Exact reproduction of user bug: search "Evrei 2:14" → present → navigate
    // with arrows through several verses to end of chapter → cross boundary.
    // The VersesList should follow to chapter 3:1, not snap back to 2:14.

    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    // Type a Romanian reference to trigger smart search (mid-chapter verse)
    const searchInput = page.getByPlaceholder(/search|caută/i).first()
    await expect(searchInput).toBeVisible({ timeout: 5000 })
    // Use Evrei 2:14 - the exact user scenario (Hebrews in Romanian)
    await searchInput.fill('Evrei 2:14')

    // Wait for smart search to navigate (indigo highlight)
    const indigoHighlight = page.locator('button[data-verse].bg-selected')
    await expect(indigoHighlight).toBeVisible({ timeout: 15000 })

    // Verify URL has select=true
    await expect(page).toHaveURL(/select=true/)

    const searchedVerse = await indigoHighlight
      .locator('span.font-semibold')
      .first()
      .textContent()
    expect(searchedVerse?.trim()).toBe('14')

    // Present the verse via Enter
    await searchInput.press('Enter')
    await expect(page.locator('button.ring-live')).toBeVisible({
      timeout: 5000,
    })

    // Navigate with ArrowDown to the last verse of Evrei 2 (18 verses), from
    // verse 14. Poll for each verse to settle before the next press: each step
    // is an async present round-trip, so a fixed sleep can drop or double a
    // step under load. Stepping with an auto-retrying assertion is deterministic.
    for (let target = 15; target <= 18; target++) {
      await page.keyboard.press('ArrowDown')
      await expect(
        page.locator('button.ring-live span.font-semibold').first(),
      ).toHaveText(String(target), { timeout: 15000 })
    }

    // Should be on the last verse now (> 14)
    const lastVNum = await page
      .locator('button.ring-live span.font-semibold')
      .first()
      .textContent()
    expect(parseInt(lastVNum!.trim(), 10)).toBeGreaterThan(14)

    // Let the last verse's present round-trip fully drain before crossing: the
    // rapid stepping above leaves broadcasts in flight, and pressing ArrowDown
    // to cross while the local navigation index hasn't settled on the last
    // verse would just re-advance within the chapter instead of crossing.
    await page.waitForTimeout(1500)

    // Cross the chapter boundary
    await page.keyboard.press('ArrowDown')

    // Should settle on chapter 3, verse 1 — NOT snapped back to verse 14. The
    // cross is an async server round-trip (navigate-temporary -> broadcast ->
    // sync effect -> next-chapter load); poll with an auto-retrying assertion
    // instead of a one-shot read after a fixed wait so we don't sample an
    // intermediate state mid-settle.
    const newHighlight = page.locator('button.ring-live')
    await expect(newHighlight.locator('span.font-semibold').first()).toHaveText(
      '1',
      { timeout: 15000 },
    )

    // CRITICAL: Verify the highlighted verse is scrolled into view
    // (the bug might show correct highlight but wrong scroll position)
    const box = await newHighlight.boundingBox()
    expect(box).toBeTruthy()
    // The verse should be in the visible area of the page (not scrolled out)
    const viewport = page.viewportSize()!
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y).toBeLessThan(viewport.height)

    // Re-check after a moment that it does not delayed-snap-back.
    await page.waitForTimeout(2000)
    const afterWait = page.locator('button.ring-live')
    await expect(afterWait.locator('span.font-semibold').first()).toHaveText(
      '1',
      { timeout: 5000 },
    )

    // Re-verify scroll position after the wait
    const afterBox = await afterWait.boundingBox()
    expect(afterBox).toBeTruthy()
    expect(afterBox!.y).toBeGreaterThanOrEqual(0)
    expect(afterBox!.y).toBeLessThan(viewport.height)

    // Verify chapter 3 header is visible (Evrei 3)
    const stickyHeaders = page.locator('.sticky span.font-bold')
    const count = await stickyHeaders.count()
    const texts: string[] = []
    for (let i = 0; i < count; i++) {
      const t = await stickyHeaders.nth(i).textContent()
      if (t?.trim()) texts.push(t.trim())
    }
    expect(texts.some((t) => t.includes('3'))).toBe(true)
  })

  test('search then arrow key across chapter boundary does not snap back (Geneza)', async ({
    page,
  }) => {
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    const searchInput = page.getByPlaceholder(/search|caută/i).first()
    await expect(searchInput).toBeVisible({ timeout: 5000 })
    await searchInput.fill('Geneza 2:25')

    const indigoHighlight = page.locator('button[data-verse].bg-selected')
    await expect(indigoHighlight).toBeVisible({ timeout: 15000 })
    await expect(page).toHaveURL(/select=true/)

    await searchInput.press('Enter')
    await expect(page.locator('button.ring-live')).toBeVisible({
      timeout: 5000,
    })

    await page.keyboard.press('ArrowDown')

    // Poll for the settled verse 1 (async boundary cross) instead of a one-shot
    // read after a fixed wait.
    await expect(
      page.locator('button.ring-live span.font-semibold').first(),
    ).toHaveText('1', { timeout: 10000 })
  })

  test('arrow key navigation across chapter boundary does not snap back', async ({
    page,
  }) => {
    // Bug: presenting a verse then using arrow keys to cross a chapter boundary
    // would snap the VersesList back to the old verse instead of following.
    // Root cause: isBrowsingRef was never cleared after presenting/navigating.

    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    // Click Geneza (Genesis) in the books list
    const geneza = page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
    await expect(geneza).toBeVisible({ timeout: 10000 })
    await geneza.click()

    // Select chapter 2 (exact: History lists verses like "Geneza 2:25")
    const chapter2 = page
      .getByRole('button', { name: '2', exact: true })
      .first()
    await expect(chapter2).toBeVisible({ timeout: 5000 })
    await chapter2.click()

    // Wait for verses to load. The list loads the chapters around this one
    // too: keep to chapter 2's own group.
    const verseButtons = page
      .locator('[data-chapter-group]')
      .filter({ has: page.locator('.sticky', { hasText: / 2$/ }) })
      .locator('.space-y-1 button.w-full.text-left')
    await expect(verseButtons.first()).toBeVisible({ timeout: 15000 })

    // Click the LAST verse to present it
    const verseCount = await verseButtons.count()
    expect(verseCount).toBeGreaterThan(0)
    await verseButtons.nth(verseCount - 1).click()

    // Verify green highlight on presented verse
    const greenHighlight = page.locator('button.ring-live')
    await expect(greenHighlight).toBeVisible({ timeout: 5000 })

    const lastVerseNum = await greenHighlight
      .locator('span.font-semibold')
      .first()
      .textContent()
    const lastNum = parseInt(lastVerseNum!.trim(), 10)
    expect(lastNum).toBeGreaterThan(0)

    // Press ArrowDown to cross into next chapter
    await page.keyboard.press('ArrowDown')

    // The green highlight settles on verse 1 of the NEXT chapter via an async
    // server round-trip (navigate-temporary -> broadcast -> sync effect ->
    // next-chapter load). Poll with an auto-retrying assertion instead of a
    // one-shot read so we don't sample an intermediate state (the old last
    // verse, or a transient mid-settle value) before it reconciles.
    await expect(
      page.locator('button.ring-live span.font-semibold').first(),
    ).toHaveText('1', { timeout: 10000 })

    // Verify a chapter header with "3" is visible
    const stickyHeaders = page.locator('.sticky span.font-bold')
    const count = await stickyHeaders.count()
    const texts: string[] = []
    for (let i = 0; i < count; i++) {
      const t = await stickyHeaders.nth(i).textContent()
      if (t?.trim()) texts.push(t.trim())
    }
    expect(texts.some((t) => t.includes('3'))).toBe(true)
  })

  test('a verse picked in the next chapter after a search is the one presented', async ({
    page,
  }) => {
    // Bug: after a search (select=true in the URL), a verse picked in the next
    // chapter of the list went up, then the page went back to the searched
    // chapter and presented the verse with the same number there.
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    const searchInput = page.getByPlaceholder(/search|caută/i).first()
    await expect(searchInput).toBeVisible({ timeout: 5000 })
    await searchInput.fill('Geneza 2:25')
    await expect(page.locator('button[data-verse].bg-selected')).toBeVisible({
      timeout: 15000,
    })
    await expect(page).toHaveURL(/select=true/)

    // The list loads chapter 3 below the searched verse.
    await page
      .locator('[data-chapter-group]')
      .filter({ has: page.locator('.sticky', { hasText: / 3$/ }) })
      .locator('button[data-verse="5"]')
      .click()

    const screenVerse = async () => {
      const response = await page.request.get('/api/presentation/state')
      const content = (await response.json()).data.temporaryContent
      return content?.type === 'bible'
        ? `${content.data.chapter}:${content.data.currentVerseIndex + 1}`
        : null
    }
    await expect(
      page.locator('button.ring-live span.font-semibold').first(),
    ).toHaveText('5')
    await expect.poll(screenVerse).toBe('3:5')

    // And it stays there: no late return to the searched chapter.
    await page.waitForTimeout(1000)
    await expect(page).toHaveURL(/chapter=3/)
    expect(await screenVerse()).toBe('3:5')
  })

  test('scrolling after selecting a verse does not warp back to it', async ({
    page,
  }) => {
    // Bug: selecting a verse armed a ~3s window that re-centered the verse
    // every ~150ms, and the window restarted on every re-render (the chapters
    // array from useQueries is a new reference each time). Scrolling — which
    // itself triggers a re-render — got yanked back to the selected verse.
    // Uses Geneza 1 deliberately: it is the first chapter of the Bible, so
    // canLoadPrevious is false and no chapter can be prepended. That rules out
    // the legitimate scroll-preservation adjustment as a cause of movement,
    // leaving the auto-scroll as the only thing that could move us.
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    const geneza = page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
    await expect(geneza).toBeVisible({ timeout: 10000 })
    await geneza.click()

    const chapter1 = page.getByRole('button', { name: /^1$/ }).first()
    await expect(chapter1).toBeVisible({ timeout: 5000 })
    await chapter1.click()

    const verseButtons = page.locator('.space-y-1 button.w-full.text-left')
    await expect(verseButtons.first()).toBeVisible({ timeout: 15000 })

    // Present the FIRST verse: its centered resting position is the very top
    // of the list, so a warp-back is unmistakable (scrollTop collapses to ~0)
    // rather than landing coincidentally near where we scrolled to.
    await verseButtons.first().click()
    await expect(page.locator('button.ring-live')).toBeVisible({
      timeout: 5000,
    })

    // Resolve the verses scroller from a verse button. `.text-left` is load
    // bearing: it is what distinguishes a verse button from the nav sidebar's
    // buttons, whose own scroll container would otherwise be measured instead.
    const readScrollTop = () =>
      page.evaluate(() => {
        const verse = document.querySelector(
          '.space-y-1 button.w-full.text-left',
        )
        const scroller = verse?.closest(
          '.overflow-y-auto',
        ) as HTMLElement | null
        return scroller?.scrollTop ?? -1
      })

    // Park the cursor over a verse so the wheel targets the verses scroller.
    const verseBox = await verseButtons.nth(3).boundingBox()
    expect(verseBox).toBeTruthy()
    await page.mouse.move(
      verseBox!.x + verseBox!.width / 2,
      verseBox!.y + verseBox!.height / 2,
    )

    // Scroll fast, well inside the re-centering window that selection armed.
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 400)
      await page.waitForTimeout(60)
    }

    await expect.poll(readScrollTop, { timeout: 5000 }).toBeGreaterThan(1000)
    const afterScroll = await readScrollTop()

    // Let the full ~3s re-centering budget elapse. Previously every remaining
    // attempt in that window would drag us back toward the presented verse.
    await page.waitForTimeout(3500)
    const afterSettle = await readScrollTop()

    // We must still be roughly where the user left off, not warped to the top.
    expect(afterSettle).toBeGreaterThan(1000)
    expect(Math.abs(afterSettle - afterScroll)).toBeLessThan(150)
  })

  test('arrow key navigation backwards across chapter boundary', async ({
    page,
  }) => {
    await page.goto('/bible')
    await page.waitForLoadState('networkidle')

    // Click Geneza
    const geneza = page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
    await expect(geneza).toBeVisible({ timeout: 10000 })
    await geneza.click()

    // Select chapter 3
    const chapter3 = page
      .getByRole('button', { name: '3', exact: true })
      .first()
    await expect(chapter3).toBeVisible({ timeout: 5000 })
    await chapter3.click()

    // Wait for verses
    const verseButtons = page.locator('.space-y-1 button.w-full.text-left')
    await expect(verseButtons.first()).toBeVisible({ timeout: 15000 })

    // Click the FIRST verse to present it
    await verseButtons.first().click()

    const greenHighlight = page.locator('button.ring-live')
    await expect(greenHighlight).toBeVisible({ timeout: 5000 })

    const verseNum = await greenHighlight
      .locator('span.font-semibold')
      .first()
      .textContent()
    expect(verseNum?.trim()).toBe('1')

    // Press ArrowUp to cross back into the previous chapter
    await page.keyboard.press('ArrowUp')

    // Should settle on the last verse of chapter 2 (number > 1), not stuck on
    // 3:1. Poll instead of a one-shot read after a fixed wait.
    await expect
      .poll(
        async () => {
          const text = await page
            .locator('button.ring-live span.font-semibold')
            .first()
            .textContent()
          return parseInt(text?.trim() ?? '0', 10)
        },
        { timeout: 10000 },
      )
      .toBeGreaterThan(1)
  })
})
