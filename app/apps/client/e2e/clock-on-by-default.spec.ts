import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * By default the clock shows on every screen, with everything presented
 * (songs, their first and last slides, Bible verses and passages, verse lists,
 * announcements), not only between items: on the projector, the stage monitor
 * and the lobby kiosk. The livestream overlay keeps none. New screens, fresh
 * installs and the bundled designs (the themes too) get it.
 */

const TIME_TEXT = /^\d{1,2}:\d{2}(:\d{2})?$/
const LYRIC = 'E2E clock by default lyric'
const VERSE = 'E2E clock by default verse'
const WITH_CLOCK = ['primary', 'stage', 'kiosk'] as const
const CONTENT_KINDS = [
  'song',
  'song_first_slide',
  'song_last_slide',
  'bible',
  'bible_passage',
  'announcement',
  'versete_tineri',
] as const

type Layouts = Record<string, { clockEnabled?: boolean }>

interface ScreenSummary {
  id: number
  type: string
}

interface Template {
  id: number
  bundledKey: string | null
  layouts: Layouts
}

/** The one bundled design without a clock: the livestream's lower third. */
const CLOCKLESS_BUNDLED = 'lower_third'

async function createScreen(request: APIRequestContext, type: string) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E Clock default ${type} ${Date.now()}`, type },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as ScreenSummary
}

async function readScreen(request: APIRequestContext, screenId: number) {
  const response = await request.get(`/api/screens/${screenId}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as {
    id: number
    name: string
    type: string
    templateId: number
    contentConfigs: Layouts
  }
}

async function readLayouts(
  request: APIRequestContext,
  screenId: number,
): Promise<Layouts> {
  return (await readScreen(request, screenId)).contentConfigs
}

/** The slide kinds of a design that show the clock, idle included. */
function kindsWithClock(layouts: Layouts) {
  return Object.keys(layouts)
    .filter((kind) => layouts[kind].clockEnabled === true)
    .sort()
}

/** Every content kind and the idle slide: what a clock-on screen shows it with. */
const ALL_WITH_CLOCK = [...CONTENT_KINDS, 'empty'].sort()

function presentVerse(request: APIRequestContext) {
  return request.post('/api/presentation/temporary-bible', {
    data: {
      verseId: 9138,
      reference: 'Ioan 3:16',
      text: VERSE,
      translationAbbreviation: 'VDC',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      bookCode: 'JHN',
      chapter: 3,
      currentVerseIndex: 15,
    },
  })
}

function visibleClock(page: Page) {
  return page.getByText(TIME_TEXT).filter({ visible: true })
}

async function bundledTemplates(request: APIRequestContext) {
  const response = await request.get('/api/slide-templates')
  expect(response.ok()).toBeTruthy()
  return ((await response.json()).data as Template[]).filter(
    (template) => template.bundledKey,
  )
}

/** Each bundled design's slide kinds with the clock, by its key. */
async function bundledClocks(request: APIRequestContext) {
  const templates = await bundledTemplates(request)
  expect(templates.length).toBeGreaterThan(4)
  return Object.fromEntries(
    templates.map((template) => [
      template.bundledKey,
      kindsWithClock(template.layouts),
    ]),
  )
}

/** Every bundled design shows the clock with everything, the lower third never. */
function expectedBundledClocks(keys: string[]) {
  return Object.fromEntries(
    keys.map((key) => [key, key === CLOCKLESS_BUNDLED ? [] : ALL_WITH_CLOCK]),
  )
}

test.describe('Clock on by default', () => {
  const screenIds: number[] = []
  const songIds: number[] = []

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    for (const id of screenIds.splice(0)) {
      await request.delete(`/api/screens/${id}`).catch(() => {})
    }
    for (const id of songIds.splice(0)) {
      await request.delete(`/api/songs/${id}`).catch(() => {})
    }
  })

  test('a new projector, stage and kiosk show the clock idle, with a song, a verse and a scene item; a livestream none; so do the bundled designs', async ({
    context,
    request,
  }) => {
    test.setTimeout(90000)
    const created = await request.post('/api/songs', {
      data: {
        title: `E2E Clock default song ${Date.now()}`,
        slides: [
          { content: LYRIC, sortOrder: 0 },
          { content: `${LYRIC} 2`, sortOrder: 1 },
        ],
      },
    })
    expect(created.status()).toBe(201)
    songIds.push((await created.json()).data.id)

    const pages: Record<string, Page> = {}
    for (const type of [...WITH_CLOCK, 'livestream']) {
      const { id } = await createScreen(request, type)
      screenIds.push(id)
      const layouts = await readLayouts(request, id)
      expect(kindsWithClock(layouts), `${type}: clock switches`).toEqual(
        type === 'livestream' ? [] : ALL_WITH_CLOCK,
      )
      pages[type] = await context.newPage()
      await pages[type].goto(`/screen/${id}`)
    }

    const expectClocks = async (state: string) => {
      for (const type of WITH_CLOCK) {
        await expect(
          visibleClock(pages[type]),
          `${type} shows the clock ${state}`,
        ).toHaveCount(1, { timeout: 10000 })
      }
      await expect(
        visibleClock(pages.livestream),
        `livestream shows no clock ${state}`,
      ).toHaveCount(0)
    }

    await request.post('/api/presentation/clear-temporary')
    await expectClocks('when idle')

    await request.post('/api/presentation/temporary-song', {
      data: { songId: songIds[0] },
    })
    for (const type of [...WITH_CLOCK, 'livestream']) {
      await expect(
        pages[type].getByText(LYRIC, { exact: true }).filter({ visible: true }),
        `${type} shows the song`,
      ).toHaveCount(1, { timeout: 10000 })
    }
    await expectClocks('with a song')

    expect((await presentVerse(request)).ok()).toBeTruthy()
    for (const type of [...WITH_CLOCK, 'livestream']) {
      await expect(
        pages[type].getByText(VERSE).filter({ visible: true }),
        `${type} shows the verse`,
      ).toHaveCount(1, { timeout: 10000 })
    }
    await expectClocks('with a Bible verse')

    // A program's scene item puts the idle slide up, clock and all (T-023).
    const scene = await request.post('/api/presentation/temporary-scene', {
      data: { obsSceneName: 'Solo' },
    })
    expect(scene.ok()).toBeTruthy()
    await expect(
      pages.primary.getByText(VERSE).filter({ visible: true }),
    ).toHaveCount(0, { timeout: 10000 })
    await expectClocks('during a scene item')

    // Every bundled design shows it with content, the lower third never.
    const clocks = await bundledClocks(request)
    expect(clocks).toHaveProperty('verses_evening')
    expect(clocks).toHaveProperty('typewriter_paper')
    expect(clocks).toEqual(expectedBundledClocks(Object.keys(clocks)))
  })
})
