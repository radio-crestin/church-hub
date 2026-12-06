import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Song slides are left-aligned by default, like a Bible verse: on a new
 * screen every lyric line starts on the same margin as the verse text. The
 * presentation state is stubbed in the browser only, so nothing here changes
 * what is live.
 */

const LONG_LINE = 'Cât de mare ești Tu, Doamne, și sfânt'
// The marker is drawn glued to its line (a no-break space before it).
const SHORT_LINE = 'Tu ești sfânt'
const MARKER = ' (x2)'
const VERSE =
  'Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu'
const KEY_LINE = 'Gama: Re major'
const SCREEN_TYPES = ['primary', 'livestream', 'kiosk', 'stage'] as const

type Content = Record<string, unknown>

const firstSongSlide: Content = {
  type: 'song',
  data: {
    songId: 1,
    title: 'E2E Left Song',
    keyLine: KEY_LINE,
    slides: [
      {
        id: 1,
        sortOrder: 0,
        content: `<p>${LONG_LINE}</p><p>${SHORT_LINE}${MARKER}</p>`,
      },
      { id: 2, sortOrder: 1, content: '<p>A doua strofă</p>' },
    ],
    currentSlideIndex: 0,
  },
}

const LAST_LINE = 'În veci de veci Te vom slăvi'
const lastSongSlide: Content = {
  type: 'song',
  data: {
    songId: 1,
    title: 'E2E Left Song',
    keyLine: null,
    slides: [
      { id: 1, sortOrder: 0, content: '<p>Prima strofă</p>' },
      { id: 2, sortOrder: 1, content: `<p>${LAST_LINE}</p><p>Amin</p>` },
    ],
    currentSlideIndex: 1,
  },
}

const bibleVerse: Content = {
  type: 'bible',
  data: {
    verseId: 1,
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
}

async function createScreen(request: APIRequestContext, type: string) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E Left ${type} ${Date.now()}`, type },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as { id: number }
}

async function readSongAlignments(request: APIRequestContext, id: number) {
  const response = await request.get(`/api/screens/${id}`)
  expect(response.ok()).toBeTruthy()
  const configs = (await response.json()).data.contentConfigs
  return {
    lyrics: ['song', 'song_first_slide', 'song_last_slide'].map(
      (kind) => configs[kind].mainText.style.alignment as string,
    ),
    amen: ['song', 'song_last_slide'].map(
      (kind) => configs[kind].amen.style.alignment as string,
    ),
  }
}

/** Serves a presentation state showing `content()`; writes are refused. */
async function serveContent(page: Page, content: () => Content) {
  await page.route('**/api/presentation/**', async (route) => {
    const request = route.request()
    if (request.method() !== 'GET') return route.abort()
    if (!new URL(request.url()).pathname.endsWith('/presentation/state')) {
      return route.continue()
    }
    const response = await route.fetch()
    const body = await response.json()
    body.data = {
      ...body.data,
      currentSongSlideId: null,
      lastSongSlideId: null,
      isPresenting: true,
      isHidden: false,
      slideHighlights: [],
      temporaryContent: content(),
      updatedAt: Date.now() + 10 ** 10,
    }
    await route.fulfill({ response, json: body })
  })
}

/** Where the rendered `text` starts and ends on screen, and its text-align. */
async function textStart(page: Page, text: string) {
  return page.evaluate((needle) => {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    )
    let found: Text | null = null
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      if (node.data.includes(needle)) found = node
    }
    if (!found?.parentElement) return null
    const range = document.createRange()
    const start = found.data.indexOf(needle)
    range.setStart(found, start)
    range.setEnd(found, start + needle.length)
    const rect = range.getClientRects()[0]
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      textAlign: getComputedStyle(found.parentElement).textAlign,
    }
  }, text)
}

async function waitForText(page: Page, text: string) {
  await expect
    .poll(() => textStart(page, text), { timeout: 10000 })
    .not.toBeNull()
  // Let the slide's entrance transition finish before measuring.
  await page.waitForTimeout(1200)
}

test.describe('Song slides left-aligned by default', () => {
  const created: number[] = []

  test.afterAll(async ({ request }) => {
    for (const id of created) {
      await request.delete(`/api/screens/${id}`).catch(() => {})
    }
  })

  for (const type of SCREEN_TYPES) {
    test(`a new ${type} screen aligns its lyrics left, its Amin to its side`, async ({
      request,
    }) => {
      const screen = await createScreen(request, type)
      created.push(screen.id)
      // The stage keeps its Amin in the top band, on the left.
      const amen = type === 'stage' ? 'left' : 'right'
      expect(await readSongAlignments(request, screen.id)).toEqual({
        lyrics: ['left', 'left', 'left'],
        amen: [amen, amen],
      })
    })
  }

  test('a song slide starts its lines on the Bible verse margin', async ({
    page,
    request,
  }, testInfo) => {
    const screen = await createScreen(request, 'primary')
    created.push(screen.id)
    let content = firstSongSlide
    await serveContent(page, () => content)
    await page.setViewportSize({ width: 1920, height: 1080 })

    await page.goto(`/screen/${screen.id}`)
    await waitForText(page, SHORT_LINE)
    const long = await textStart(page, LONG_LINE)
    const short = await textStart(page, SHORT_LINE)
    const key = await textStart(page, KEY_LINE)
    await page.screenshot({ path: testInfo.outputPath('song-slide.png') })

    expect(long?.textAlign).toBe('left')
    // Lines of different lengths start at the same x: left, not centred.
    expect(Math.abs((long?.left ?? 0) - (short?.left ?? -100))).toBeLessThan(3)
    // The gama sits on the left as well, near the lyrics' margin.
    expect(key?.left).toBeLessThan((long?.left ?? 0) + 40)

    content = bibleVerse
    await page.goto(`/screen/${screen.id}`)
    await waitForText(page, VERSE.slice(0, 20))
    const verse = await textStart(page, VERSE.slice(0, 20))
    await page.screenshot({ path: testInfo.outputPath('bible-slide.png') })

    expect(verse?.textAlign).toBe('left')
    expect(Math.abs((verse?.left ?? 0) - (long?.left ?? -100))).toBeLessThan(3)
  })

  test('the Amin sits bottom-right, on the lyrics margin', async ({
    page,
    request,
  }, testInfo) => {
    const screen = await createScreen(request, 'primary')
    created.push(screen.id)
    await serveContent(page, () => lastSongSlide)
    await page.setViewportSize({ width: 1920, height: 1080 })

    await page.goto(`/screen/${screen.id}`)
    await waitForText(page, 'Amin')
    const amen = await textStart(page, 'Amin')
    const lyric = await textStart(page, LAST_LINE)
    await page.screenshot({ path: testInfo.outputPath('last-slide.png') })

    expect(amen?.textAlign).toBe('right')
    // On the lyrics' right margin (6% of the width), below the lyrics.
    expect(Math.abs((amen?.right ?? 0) - 1920 * 0.94)).toBeLessThan(40)
    expect(amen?.top).toBeGreaterThan(1080 * 0.8)
    expect(lyric?.left).toBeLessThan(1920 * 0.1)
  })
})
