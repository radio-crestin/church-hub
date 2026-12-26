import {
  expect,
  type Page,
  type Request,
  type Response,
  type Route,
  test,
} from '@playwright/test'

/**
 * Stepping through a chapter with the arrows, the Bible page moves its cursor
 * at once and sends each verse after. Every send comes back, often once the
 * cursor has moved on. These specs hold the page's own traffic back so the
 * late echo arrives every time:
 * - the answer to an earlier verse must not step the page back;
 * - stepping into the next chapter must wait for the verse it steps from;
 * - a move made on another device must still be followed.
 */

// The server holds one presentation state: no sibling test may present.
test.describe.configure({ mode: 'serial' })

const PRESENT_URL = '**/api/presentation/temporary-bible'

/** The verse number the page shows as live. */
const liveVerse = (page: Page) =>
  page.locator('button.ring-live span.font-semibold').first()

/** The verse number on the projector (the server's state). */
async function screenVerse(page: Page) {
  const response = await page.request.get('/api/presentation/state')
  const { data } = await response.json()
  if (data.temporaryContent?.type !== 'bible') return null
  const { chapter, currentVerseIndex } = data.temporaryContent.data
  return `${chapter}:${currentVerseIndex + 1}`
}

/** The verse index a present request sends (0-based). */
const sentIndex = (request: Request) =>
  request.postDataJSON().currentVerseIndex as number

/** The page's answer to presenting the verse at `index`. */
const isAnswerTo = (index: number) => (response: Response) =>
  response.url().includes('/api/presentation/temporary-bible') &&
  sentIndex(response.request()) === index

const isChapterStep = (response: Response) =>
  response.url().includes('/api/presentation/navigate-temporary')

/** A gate a route handler waits on until the test opens it. */
function gate() {
  let open!: () => void
  const opened = new Promise<void>((resolve) => {
    open = resolve
  })
  return { opened, open }
}

/** Opens a chapter of Geneza; returns a lookup of its verses by number. */
async function openChapter(page: Page, chapter: number) {
  await page.goto('/bible')
  await page.waitForLoadState('networkidle')
  // Exact names: History lists verses like "Geneza 1:2", which would match.
  await page
    .getByRole('button', { name: 'Geneza', exact: true })
    .first()
    .click()
  await page
    .getByRole('button', { name: String(chapter), exact: true })
    .first()
    .click()
  // The list loads the chapters around this one too: keep to its own group.
  const group = page.locator('[data-chapter-group]').filter({
    has: page.locator('.sticky', { hasText: new RegExp(` ${chapter}$`) }),
  })
  const verse = (number: number) =>
    group.locator(`button[data-verse="${number}"]`)
  await expect(verse(1)).toBeVisible({ timeout: 15000 })
  return verse
}

test.beforeEach(async ({ page }) => {
  await page.request.post('/api/presentation/clear-temporary')
})

test('late answers never step the page back, also into the next chapter', async ({
  page,
}) => {
  await test.step('a late answer to an earlier verse does not step the page back', async () => {
    const verse = await openChapter(page, 1)
    await verse(1).click()
    await expect(liveVerse(page)).toHaveText('1')
    await expect.poll(() => screenVerse(page)).toBe('1:1')

    // The answer to verse 2 is held until the page has moved on to verse 3.
    const verse2Answer = gate()
    await page.route(PRESENT_URL, async (route) => {
      const response = await route.fetch()
      if (sentIndex(route.request()) === 1) await verse2Answer.opened
      await route.fulfill({ response })
    })

    await page.keyboard.press('ArrowDown')
    await expect(liveVerse(page)).toHaveText('2')
    await expect.poll(() => screenVerse(page)).toBe('1:2')

    const verse3Answered = page.waitForResponse(isAnswerTo(2))
    await page.keyboard.press('ArrowDown')
    await expect(liveVerse(page)).toHaveText('3')
    await verse3Answered
    await expect.poll(() => screenVerse(page)).toBe('1:3')

    const verse2Answered = page.waitForResponse(isAnswerTo(1))
    verse2Answer.open()
    await verse2Answered

    // The page, its preview and the projector all stay on verse 3.
    const preview = page.locator('[data-testid="live-preview"]:visible').first()
    for (let check = 0; check < 5; check++) {
      await expect(liveVerse(page)).toHaveText('3')
      await expect(preview).toContainText('1:3')
      // A late echo would move it back within a second: looked at five times.
      await page.waitForTimeout(200)
    }
    expect(await screenVerse(page)).toBe('1:3')

    // A move made elsewhere (the phone remote's Next) is still followed.
    const next = await page.request.post(
      '/api/presentation/navigate-temporary',
      {
        data: { direction: 'next', requestTimestamp: Date.now() },
      },
    )
    expect(next.ok()).toBeTruthy()
    await expect(liveVerse(page)).toHaveText('4')
    await expect(preview).toContainText('1:4')
  })
  await test.step('stepping into the next chapter waits for the verse it steps from', async () => {
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await page.request.post('/api/presentation/clear-temporary')
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const verse = await openChapter(page, 2)

    // The last verse of Geneza 2 reaches the server only when the test lets it.
    const lastVerseSent = gate()
    await page.route(PRESENT_URL, async (route: Route) => {
      await lastVerseSent.opened
      await route.continue()
    })

    // Geneza 2 ends at verse 25.
    await verse(25).click()
    await expect(liveVerse(page)).toHaveText('25')

    // Down on the last verse, while that verse is still on its way. A step sent
    // at once lands first and finds nothing to step from; give it the time to.
    await page.keyboard.press('ArrowDown')
    await page
      .waitForResponse(isChapterStep, { timeout: 1500 })
      .catch(() => null)
    lastVerseSent.open()

    await expect(liveVerse(page)).toHaveText('1', { timeout: 10000 })
    await expect.poll(() => screenVerse(page)).toBe('3:1')
  })
})
