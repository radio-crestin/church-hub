import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The clock shows on every screen and on everything presented where the
 * operators enabled it (T-138: «in ultima versiune nu se afiseaza ceasul»).
 * The factory design had turned the projector's idle clock off, and a design
 * saved by an older version kept its clock switch where only the renderer
 * still looked. Each test makes its own screens and removes them.
 */

const TIME_TEXT = /^\d{1,2}:\d{2}(:\d{2})?$/
const VERSE = 'E2E clock verse on every screen'

type ContentConfigs = Record<string, Record<string, unknown>>

async function createScreen(request: APIRequestContext, type: string) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E Clock ${type} ${Date.now()}`, type },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as { id: number }
}

async function readContentConfigs(
  request: APIRequestContext,
  screenId: number,
): Promise<ContentConfigs> {
  const response = await request.get(`/api/screens/${screenId}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.contentConfigs
}

async function saveContentConfig(
  request: APIRequestContext,
  screenId: number,
  contentType: string,
  config: Record<string, unknown>,
) {
  const response = await request.put(
    `/api/screens/${screenId}/config/${contentType}`,
    { data: { config } },
  )
  expect(response.ok()).toBeTruthy()
}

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

test.describe('Clock on every screen', () => {
  const screenIds: number[] = []

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    for (const id of screenIds.splice(0)) {
      await request.delete(`/api/screens/${id}`).catch(() => {})
    }
  })

  test("an older design's clock switch still decides, and the editor reads it", async ({
    page,
    request,
  }) => {
    const { id } = await createScreen(request, 'primary')
    screenIds.push(id)
    const configs = await readContentConfigs(request, id)

    // Saved by an earlier version: the switch under `clock`, none of its own.
    const { clockEnabled: _idle, ...idle } = configs.empty
    await saveContentConfig(request, id, 'empty', {
      ...idle,
      clock: { enabled: false },
    })
    const { clockEnabled: _verse, ...verse } = configs.bible
    await saveContentConfig(request, id, 'bible', {
      ...verse,
      clock: { enabled: true },
    })

    const read = await readContentConfigs(request, id)
    expect(read.empty.clockEnabled).toBe(false)
    expect(read.empty).not.toHaveProperty('clock')
    expect(read.bible.clockEnabled).toBe(true)
    expect(read.bible).not.toHaveProperty('clock')

    await page.goto(`/screen/${id}`)
    expect((await presentVerse(request)).ok()).toBeTruthy()
    await expect(page.getByText(VERSE).filter({ visible: true })).toHaveCount(
      1,
      { timeout: 10000 },
    )
    await expect(visibleClock(page)).toHaveCount(1, { timeout: 10000 })

    await request.post('/api/presentation/clear-temporary')
    await expect(page.getByText(VERSE).filter({ visible: true })).toHaveCount(
      0,
      { timeout: 10000 },
    )
    await expect(visibleClock(page)).toHaveCount(0)
  })
})
