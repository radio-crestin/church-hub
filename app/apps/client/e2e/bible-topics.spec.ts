import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Bible verses by topic (CH-203): the bundled OpenBible.info topics are there
 * on a fresh install, found by their Romanian or English title on the Bible
 * page, read in the selected translation and presented from the topic.
 */

interface Topic {
  id: number
  key: string
  titleEn: string
  titleRo: string
  referenceCount: number
}

async function topics(request: APIRequestContext): Promise<Topic[]> {
  return (await (await request.get('/api/bible/topics')).json()).data
}

async function translationId(request: APIRequestContext, language: string) {
  const all = (await (await request.get('/api/bible/translations')).json())
    .data as { id: number; language: string }[]
  const translation = all.find((t) => t.language === language)
  expect(translation, `a bundled ${language} Bible`).toBeTruthy()
  return translation!.id
}

/** The verse on the screens, as "Book chapter:verse", or null. */
async function presentedReference(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  const content = state.temporaryContent
  if (state.isHidden || content?.type !== 'bible') return null
  return `${content.data.bookName} ${content.data.chapter}:${content.data.currentVerseIndex + 1}`
}

async function openTopicsPanel(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
    window.localStorage.setItem('bible:topics-open', 'true')
  })
  await page.goto('/bible')
  const panel = page.getByTestId('bible-topics-panel')
  await expect(panel).toBeVisible()
  return panel
}

test.describe('Bible topics', () => {
  // The Bible page follows the one global presentation state.
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  // A verse left on screen would be live on the next spec's Bible page.
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  test('the bundled topics are found by their Romanian and English titles, in the selected translation', async ({
    request,
    page,
  }) => {
    await test.step('the bundled topics are there on a fresh install', async () => {
      const all = await topics(request)
      expect(all.length).toBeGreaterThanOrEqual(100)
      const love = all.find((topic) => topic.key === 'gods-love')
      expect(love).toMatchObject({
        titleEn: "God's love",
        titleRo: 'Dragostea lui Dumnezeu',
      })
      expect(love!.referenceCount).toBeGreaterThanOrEqual(10)
    })
    await test.step('the search finds a topic by its Romanian and its English title', async () => {
      const panel = await openTopicsPanel(page)
      const search = panel.getByTestId('bible-topics-search')
      const forgiveness = panel.getByTestId('bible-topic-forgiveness')

      // Romanian, typed without diacritics
      await search.fill('iertarea')
      await expect(forgiveness).toBeVisible()
      await expect(forgiveness).toContainText('Iertarea')
      await expect(panel.getByTestId('bible-topic-prayer')).toHaveCount(0)

      // English
      await search.fill('Forgiveness')
      await expect(forgiveness).toBeVisible()
      await expect(panel.getByTestId('bible-topic-prayer')).toHaveCount(0)

      await search.fill('')
      await expect(panel.getByTestId('bible-topic-prayer')).toBeVisible()
    })
    await test.step('a topic shows its verses in the selected translation', async () => {
      const love = (await topics(request)).find((t) => t.key === 'gods-love')!
      const english = await translationId(request, 'en')
      const inEnglish = (
        await (
          await request.get(
            `/api/bible/topics/${love.id}?translationId=${english}`,
          )
        ).json()
      ).data
      expect(inEnglish.passages[0].reference).toBe('John 3:16')
      expect(inEnglish.passages[0].verses[0].text).toContain(
        'For God so loved the world',
      )

      // On the page, in its (Romanian) translation
      const panel = await openTopicsPanel(page)
      await panel.getByTestId('bible-topic-gods-love').click()
      await expect(panel.getByTestId('bible-topic-title')).toHaveText(
        'Dragostea lui Dumnezeu',
      )
      const first = panel.getByTestId('bible-topic-passage').first()
      await expect(first).toContainText('Ioan 3:16')
      await expect(first).toContainText('atât de mult a iubit Dumnezeu lumea')
      await expect(panel.getByTestId('bible-topic-passage')).toHaveCount(
        love.referenceCount,
      )
    })
  })

  test('a verse presented from a topic is on the screen, and Next presents the following one', {
    tag: '@smoke',
  }, async ({ page, request }) => {
    const panel = await openTopicsPanel(page)
    await panel.getByTestId('bible-topic-gods-love').click()
    const passages = panel.getByTestId('bible-topic-passage')
    await passages.first().getByRole('button').first().click()

    await expect.poll(() => presentedReference(request)).toBe('Ioan 3:16')
    await expect(passages.first()).toHaveAttribute('data-active', 'true')
    await expect(
      page.locator('[data-testid="live-preview"]:visible').first(),
    ).toContainText('Fiindcă atât de mult a iubit Dumnezeu', {
      timeout: 15000,
    })

    await panel.getByTestId('bible-topic-next').click()
    await expect.poll(() => presentedReference(request)).toBe('Romani 5:8')
    await expect(passages.nth(1)).toHaveAttribute('data-active', 'true')

    const screens = (await (await request.get('/api/screens')).json()).data as {
      id: number
      type: string
    }[]
    const primary = screens.find((screen) => screen.type === 'primary')
    expect(primary, 'the default primary screen').toBeTruthy()
    await page.goto(`/screen/${primary!.id}`)
    await expect(page.locator('body')).toContainText('Dumnezeu', {
      timeout: 15000,
    })
    await expect(page.locator('body')).toContainText('Romani 5:8')
  })

  test.describe('as a slideshow timed to the text', () => {
    const READING_SPEED = 'bible_reading_speed'

    /** The slideshow on screen: its list, place and mode, or null. */
    async function slideshowOnScreen(request: APIRequestContext) {
      const state = (
        await (await request.get('/api/presentation/state')).json()
      ).data
      const content = state.temporaryContent
      if (state.isHidden || content?.type !== 'versete_tineri') return null
      return {
        slideshow: content.data.slideshow as string,
        index: content.data.currentEntryIndex as number,
        reference: content.data.entries[content.data.currentEntryIndex]
          .reference as string,
        autoAdvance: !!content.data.autoAdvance,
        loop: !!content.data.loop,
      }
    }

    test.beforeAll(async ({ request }) => {
      // Every verse then gets the shortest time on screen, 3 s.
      const saved = await request.post('/api/settings/app_settings', {
        data: { key: READING_SPEED, value: '6000' },
      })
      expect(saved.ok()).toBe(true)
    })

    test.afterAll(async ({ request }) => {
      await request.delete(`/api/settings/app_settings/${READING_SPEED}`)
    })

    test('▶ plays a topic once, moving on by itself and staying on its last verse; 🔁 loops it', async ({
      page,
      request,
    }) => {
      await test.step('▶ presents the whole topic, moving on by itself, and ▶ again stops it', async () => {
        const love = (await topics(request)).find((t) => t.key === 'gods-love')!
        const panel = await openTopicsPanel(page)
        await panel.getByTestId('bible-topic-gods-love').click()
        await expect(panel.getByTestId('bible-topic-passage')).toHaveCount(
          love.referenceCount,
        )

        await panel.getByTestId('bible-topic-play').click()
        await expect
          .poll(() => slideshowOnScreen(request))
          .toMatchObject({
            slideshow: `topic:${love.id}`,
            index: 0,
            reference: 'Ioan 3:16',
            autoAdvance: true,
            loop: false,
          })
        const play = panel.getByTestId('bible-topic-play')
        await expect(play).toHaveAttribute('aria-pressed', 'true')
        const position = panel.getByTestId('bible-topic-position')
        await expect(position).toHaveText(`1/${love.referenceCount}`)
        await expect(
          panel.getByTestId('bible-topic-passage').first(),
        ).toHaveAttribute('data-active', 'true')

        // After the first verse's reading time, the second goes up on its own.
        await expect
          .poll(async () => (await slideshowOnScreen(request))?.index, {
            timeout: 10_000,
          })
          .toBe(1)
        await expect(position).toHaveText(`2/${love.referenceCount}`)

        await play.click()
        await expect.poll(() => slideshowOnScreen(request)).toBeNull()
        await expect(play).toHaveAttribute('aria-pressed', 'false')
      })
      await test.step('🔁 plays the topic in a loop', async () => {
        await request.post('/api/presentation/clear-temporary')
        const panel = await openTopicsPanel(page)
        await panel.getByTestId('bible-topic-gods-love').click()
        const loop = panel.getByTestId('bible-topic-loop')
        await loop.click()
        await expect
          .poll(async () => (await slideshowOnScreen(request))?.loop)
          .toBe(true)
        await expect(loop).toHaveAttribute('aria-pressed', 'true')
        await loop.click()
        await expect.poll(() => slideshowOnScreen(request)).toBeNull()
      })
      await test.step('a slideshow played once stays on its last verse', async () => {
        await request.post('/api/presentation/clear-temporary')
        const entry = (reference: string, text: string) => ({
          id: 1,
          personName: '',
          reference,
          bookCode: 'JHN',
          bookName: 'Ioan',
          startChapter: 3,
          startVerse: 16,
          endChapter: 3,
          endVerse: 16,
          text,
          sortOrder: 0,
        })
        const presented = await request.post(
          '/api/presentation/temporary-versete-tineri',
          {
            data: {
              entries: [entry('A 1:1', 'unu'), entry('B 2:2', 'doi')],
              autoAdvance: true,
              slideshow: 'topic:test',
            },
          },
        )
        expect(presented.ok()).toBe(true)
        await expect
          .poll(async () => (await slideshowOnScreen(request))?.reference, {
            timeout: 10_000,
          })
          .toBe('B 2:2')
        // A reading time later it still shows the last verse.
        await new Promise((resolve) => setTimeout(resolve, 4000))
        expect((await slideshowOnScreen(request))?.reference).toBe('B 2:2')
      })
    })
  })
})
