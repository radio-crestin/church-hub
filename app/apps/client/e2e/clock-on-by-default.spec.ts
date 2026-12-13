import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { label } from './helpers/background-media'
import { ExtraServer } from './helpers/extra-server'

/**
 * By default the clock shows on every screen, with everything presented
 * (songs, their first and last slides, Bible verses and passages, verse lists,
 * announcements), not only between items: on the projector, the stage monitor
 * and the lobby kiosk. The livestream overlay keeps none. New screens, fresh
 * installs and the bundled designs (the themes too, so a Bible topic's
 * slideshow) get it; a screen with a design of its own keeps its switches.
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

  test('a new projector, stage and kiosk show the clock with a song and a verse; a livestream none', async ({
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
  })

  test('every bundled design but the lower third shows the clock with content, the themes too', async ({
    request,
  }) => {
    const clocks = await bundledClocks(request)
    expect(clocks).toHaveProperty('verses_evening')
    expect(clocks).toHaveProperty('typewriter_paper')
    expect(clocks).toEqual(expectedBundledClocks(Object.keys(clocks)))
  })

  test("a screen drawn with a theme, and a Bible topic's slideshow, show the clock", async ({
    page,
    request,
  }) => {
    test.setTimeout(60000)
    const themed = await createScreen(request, 'primary')
    screenIds.push(themed.id)
    const own = await readScreen(request, themed.id)
    const theme = (await bundledTemplates(request)).find(
      (template) => template.bundledKey === 'typewriter_night',
    )
    expect(theme, 'the Typewriter · Night theme').toBeTruthy()
    // As Settings, Screens does when a theme is picked for the screen.
    const picked = await request.post('/api/screens', {
      data: {
        id: own.id,
        name: own.name,
        type: own.type,
        templateId: theme!.id,
      },
    })
    expect(picked.ok()).toBeTruthy()
    await request.delete(`/api/slide-templates/${own.templateId}`)

    await page.goto(`/screen/${themed.id}`)
    expect((await presentVerse(request)).ok()).toBeTruthy()
    await expect(page.getByText(VERSE).filter({ visible: true })).toHaveCount(
      1,
      { timeout: 10000 },
    )
    await expect(visibleClock(page), 'the themed screen').toHaveCount(1)

    // A topic without a template of its own draws with a bundled theme.
    const topics = (await (await request.get('/api/bible/topics')).json())
      .data as { id: number; key: string; templateId: number }[]
    const love = topics.find((topic) => topic.key === 'gods-love')
    expect(love, 'the bundled topic').toBeTruthy()
    const topicTheme = (await bundledTemplates(request)).find(
      (template) => template.id === love!.templateId,
    )
    expect(topicTheme, "the topic's fitting bundled theme").toBeTruthy()

    const plain = await createScreen(request, 'primary')
    screenIds.push(plain.id)
    await page.goto(`/screen/${plain.id}`)
    const slideshow = await request.post(
      '/api/presentation/temporary-versete-tineri',
      {
        data: {
          entries: [
            {
              id: 1,
              personName: '',
              reference: 'Ioan 3:16',
              bookCode: 'JHN',
              bookName: 'Ioan',
              startChapter: 3,
              startVerse: 16,
              endChapter: 3,
              endVerse: 16,
              text: VERSE,
              sortOrder: 0,
            },
          ],
          slideshow: `topic:${love!.id}`,
          templateId: love!.templateId,
        },
      },
    )
    expect(slideshow.ok()).toBeTruthy()
    await expect(page.getByText(VERSE).filter({ visible: true })).toHaveCount(
      1,
      { timeout: 10000 },
    )
    await expect(visibleClock(page), "the topic's slideshow").toHaveCount(1)
  })

  test("the screen editor's clock switch is on for a new projector's songs and verses", async ({
    page,
    request,
  }) => {
    const { id } = await createScreen(request, 'primary')
    screenIds.push(id)

    await page.goto(`/settings/screens?screen=${id}`)
    await page
      .locator(`[data-testid="screen-card"][data-screen-id="${id}"]`)
      .getByRole('button', {
        name: label('settings', 'sections.screens.actions.edit'),
      })
      .click()
    await expect(page.getByTestId('screen-editor-save')).toBeVisible({
      timeout: 10000,
    })

    for (const kind of ['song', 'bible']) {
      await page.getByTestId(`screen-editor-slide-${kind}`).click()
      await expect(
        page.getByTestId('screen-editor-clock-enabled'),
        `${kind}: the clock switch`,
      ).toBeChecked()
      await expect(
        page.getByTestId('screen-editor-element-clock'),
      ).toBeVisible()
    }
  })
})

test.describe('Clock on by default: a fresh install', () => {
  test.describe.configure({ timeout: 600_000 })

  let server: ExtraServer

  test.beforeAll(async () => {
    server = new ExtraServer()
    await server.start()
  })

  test.afterAll(async () => {
    await server?.dispose()
  })

  test('its screens and bundled designs show the clock with content, the livestream none', async () => {
    const api = await server.adminRequest()
    const response = await api.get('/api/screens')
    expect(response.ok()).toBeTruthy()
    const screens = (await response.json()).data as ScreenSummary[]
    expect(screens.map((screen) => screen.type).sort()).toEqual([
      'kiosk',
      'livestream',
      'primary',
      'stage',
    ])
    for (const screen of screens) {
      const layouts = await readLayouts(api, screen.id)
      expect(kindsWithClock(layouts), `${screen.type}: clock switches`).toEqual(
        screen.type === 'livestream' ? [] : ALL_WITH_CLOCK,
      )
    }
    const clocks = await bundledClocks(api)
    expect(clocks).toEqual(expectedBundledClocks(Object.keys(clocks)))
  })
})
