import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Next and Previous on a verse presented from a Bible topic walk the topic's
 * list: every verse of a passage, then the next passage's first verse (back:
 * the previous passage's last), never on into the rest of the chapter. Past
 * the topic's last verse the screen clears, as at the end of a song.
 *
 * The bundled "love" topic starts 1 Corinthians 13:4-8, 1 Corinthians 16:14,
 * John 3:16, Galatians 5:13-14 and ends 1 John 4:7.
 */

// The server holds one presentation state: no sibling test may present.
test.describe.configure({ mode: 'serial' })

const FIRST_PASSAGES = [
  '13:4',
  '13:5',
  '13:6',
  '13:7',
  '13:8',
  '16:14',
  '3:16',
  '5:13',
  '5:14',
]

/** The verse on the screens as "chapter:verse", with its topic passage. */
async function onScreen(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  const content = state.temporaryContent
  if (state.isHidden || content?.type !== 'bible') return null
  const verse = (content.data.reference as string).match(/(\d+:\d+)/)?.[1]
  const passage = content.data.topic?.passage
  return {
    verse,
    passage: passage
      ? `${passage.chapter}:${passage.startVerse}-${passage.endVerse}`
      : null,
  }
}

async function verseOnScreen(request: APIRequestContext) {
  return (await onScreen(request))?.verse ?? null
}

async function navigate(request: APIRequestContext, direction: string) {
  const response = await request.post('/api/presentation/navigate-temporary', {
    data: { direction, requestTimestamp: Date.now() },
  })
  expect(response.ok()).toBe(true)
}

/** The verse number the Bible page's list shows as live. */
const liveVerseRow = (page: Page) =>
  page.locator('button.ring-live span.font-semibold').first()

async function openLoveTopic(page: Page) {
  const panel = page.getByTestId('bible-topics-panel')
  await panel.getByTestId('bible-topics-search').fill('love')
  await panel.getByTestId('bible-topic-love').click()
  await expect(panel.getByTestId('bible-topic-passage').first()).toContainText(
    '13:4-8',
  )
  return panel
}

/**
 * Presents a passage of the open topic (its first verse), clicking its
 * reference as an operator would: the passage's whole block is its button,
 * and 1 Corinthians 13:4-8 is taller than the list shows at 1280×720 (the
 * right column scrolls instead), so its centre can lie outside the list.
 */
async function presentPassage(page: Page, index: number) {
  await page
    .getByTestId('bible-topics-panel')
    .getByTestId('bible-topic-passage')
    .nth(index)
    .getByTestId('bible-topic-passage-reference')
    .click()
}

test.describe('Next and Previous through a Bible topic', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post('/api/presentation/clear-temporary')
    await page.addInitScript(() => {
      window.localStorage.setItem('church-hub-language', 'ro')
      window.localStorage.setItem('bible:topics-open', 'true')
      // Proposals (open by default) would leave Teme too short for its passages.
      window.localStorage.setItem('bible:proposals-open', 'false')
    })
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  test("a topic's passages walk verse by verse with the arrows, the server's step and a phone's bar, and clear past the end", async ({
    page,
    request,
  }) => {
    await test.step("the arrows walk a topic's passages verse by verse, back, and past its end the screen clears", async () => {
      await test.step('the arrows walk every verse of a passage, then the next passage, and back', async () => {
        await page.goto('/bible')
        const panel = await openLoveTopic(page)
        const passages = panel.getByTestId('bible-topic-passage')

        await presentPassage(page, 0)
        await expect
          .poll(() => onScreen(request))
          .toEqual({
            verse: '13:4',
            passage: '13:4-8',
          })
        // The page follows the screen to the verse's chapter, where its arrows work.
        await expect(liveVerseRow(page)).toHaveText('4')

        // Before the topic's first verse there is nothing: it stays (stepped
        // back into the chapter, 13:3, the next step would land on 13:4).
        await page.keyboard.press('ArrowLeft')
        await page.keyboard.press('ArrowRight')
        await expect.poll(() => verseOnScreen(request)).toBe('13:5')

        for (const verse of FIRST_PASSAGES.slice(2)) {
          await page.keyboard.press('ArrowRight')
          await expect.poll(() => verseOnScreen(request)).toBe(verse)
        }
        // The stepped-to passage is the topic's (its template follows it), the
        // topic list marks it and the Bible list follows the screen.
        await expect
          .poll(() => onScreen(request))
          .toEqual({
            verse: '5:14',
            passage: '5:13-14',
          })
        await expect(passages.nth(3)).toHaveAttribute('data-active', 'true')
        await expect(liveVerseRow(page)).toHaveText('14')
        await expect(
          page.locator('[data-testid="live-preview"]:visible').first(),
        ).toContainText('5:14', { timeout: 15000 })

        // Back across the boundaries: a passage's first verse goes to the
        // previous passage's last.
        for (const verse of [...FIRST_PASSAGES].reverse().slice(1, 5)) {
          await page.keyboard.press('ArrowLeft')
          await expect.poll(() => verseOnScreen(request)).toBe(verse)
        }
        await expect
          .poll(() => onScreen(request))
          .toEqual({
            verse: '13:8',
            passage: '13:4-8',
          })
        await expect(passages.first()).toHaveAttribute('data-active', 'true')
        await expect(liveVerseRow(page)).toHaveText('8')
      })
      await test.step('past the topic’s last verse the screen clears', async () => {
        await request.post('/api/presentation/clear-temporary')
        await page.goto('/bible')
        const panel = await openLoveTopic(page)
        const passages = panel.getByTestId('bible-topic-passage')
        const last = (await passages.count()) - 1

        await presentPassage(page, last)
        await expect.poll(() => verseOnScreen(request)).toBe('4:7')
        await expect(liveVerseRow(page)).toHaveText('7')

        await page.keyboard.press('ArrowRight')
        await expect.poll(() => onScreen(request)).toBeNull()
      })
    })
    await test.step("the server's step and a phone's bottom bar walk the topic too", async () => {
      await request.post('/api/presentation/clear-temporary')
      await test.step('the control room, MIDI and remotes (the server’s step) follow the topic too', async () => {
        await page.goto('/bible')
        await openLoveTopic(page)
        await presentPassage(page, 0)
        await expect.poll(() => verseOnScreen(request)).toBe('13:4')

        for (let step = 0; step < 5; step++) await navigate(request, 'next')
        await expect
          .poll(() => onScreen(request))
          .toEqual({
            verse: '16:14',
            passage: '16:14-14',
          })
        await navigate(request, 'prev')
        await expect.poll(() => verseOnScreen(request)).toBe('13:8')
      })
      await test.step('on a phone, the bottom bar’s Next walks the topic the same way', async () => {
        await request.post('/api/presentation/clear-temporary')
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto('/bible')
        await page.getByTestId('workspace-tab-topics').click()
        await openLoveTopic(page)
        await presentPassage(page, 0)
        await expect.poll(() => verseOnScreen(request)).toBe('13:4')

        const next = page.getByTestId('bible-phone-next')
        for (const verse of FIRST_PASSAGES.slice(1, 7)) {
          await next.click()
          await expect.poll(() => verseOnScreen(request)).toBe(verse)
        }
        await page.getByTestId('bible-phone-prev').click()
        await expect.poll(() => verseOnScreen(request)).toBe('16:14')
      })
    })
  })
})
