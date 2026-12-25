import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The song's title at the bottom of the projector, so the room remembers it
 * (T-029). It is an element of a screen's song layout, off until a screen
 * turns it on, and it shows on every slide of the song — first (with the
 * gama) and last (with the Amin) too.
 */

const KEY = 'GAMA-Re'
const LYRICS = ['Title first verse', 'Title middle verse', 'Title last verse']

async function createScreen(
  request: APIRequestContext,
  type = 'primary',
): Promise<number> {
  const response = await request.post('/api/screens', {
    data: { name: `E2E SongTitle ${type} ${Date.now()}`, type },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.id as number
}

async function songConfig(request: APIRequestContext, screenId: number) {
  const { data } = await (await request.get(`/api/screens/${screenId}`)).json()
  return data.contentConfigs
}

async function showTitle(
  request: APIRequestContext,
  screenId: number,
  extra: Record<string, unknown> = {},
) {
  const { song } = await songConfig(request, screenId)
  song.songTitle = { ...song.songTitle, hidden: false, ...extra }
  const put = await request.put(`/api/screens/${screenId}/config/song`, {
    data: { config: song },
  })
  expect(put.ok()).toBeTruthy()
}

async function showStrip(request: APIRequestContext, screenId: number) {
  const { data } = await (await request.get(`/api/screens/${screenId}`)).json()
  const put = await request.put(`/api/screens/${screenId}/next-slide-config`, {
    data: { config: { ...data.nextSlideConfig, enabled: true } },
  })
  expect(put.ok()).toBeTruthy()
}

async function createSong(
  request: APIRequestContext,
  title: string,
  extra: Record<string, unknown> = {},
) {
  const response = await request.post('/api/songs', {
    data: {
      ...extra,
      title,
      keyLine: KEY,
      slides: LYRICS.map((text, i) => ({
        content: `<p>${text}${i === LYRICS.length - 1 ? ' Amin' : ''}</p>`,
        sortOrder: i,
      })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function navigate(request: APIRequestContext, direction: string) {
  const response = await request.post('/api/presentation/navigate-temporary', {
    data: { direction, requestTimestamp: Date.now() },
  })
  expect(response.ok()).toBeTruthy()
}

/** The text as drawn: each text is preceded by a hidden copy used to measure it. */
function shown(page: Page, text: string) {
  return page.getByText(text, { exact: true }).last()
}

test('the song title is off on a new screen, and once on shows on every slide, with its number', async ({
  page,
  request,
}) => {
  const screenId = await createScreen(request)
  const title = `Cântarea de test ${Date.now()}`
  const songId = await createSong(request, title)
  const stamp = Date.now()
  // The songbook "Pe Drumul Credinței" (PDC), as the church's songs are
  // stored: the number leads the title, "019 - La masa Ta…".
  const name = 'Pe Drumul Credinței'
  const { data: categories } = await (
    await request.get('/api/categories')
  ).json()
  let category = categories.find((c: { name: string }) => c.name === name)
  const created = !category
  if (created) {
    category = (
      await (await request.post('/api/categories', { data: { name } })).json()
    ).data
  }
  const numbered = await createSong(request, `019 - La masa Ta ${stamp}`, {
    categoryId: category.id,
  })
  // A number kept only as the hymn number counts too.
  const hymn = await createSong(request, `Cântare cu număr ${stamp}`, {
    hymnNumber: '12',
  })
  const present = (id: number, slideIndex: number) =>
    request.post('/api/presentation/temporary-song', {
      data: { songId: id, slideIndex },
    })

  try {
    await test.step('off on a new screen, set on the song layout alone', async () => {
      const configs = await songConfig(request, screenId)
      expect(configs.song.songTitle).toMatchObject({
        hidden: true,
        showNumber: false,
      })
      expect(configs.song_first_slide.songTitle).toBeUndefined()
      expect(configs.song_last_slide.songTitle).toBeUndefined()
      await present(songId, 0)
      await page.goto(`/screen/${screenId}`)
      await expect(shown(page, LYRICS[0])).toBeVisible({ timeout: 15000 })
      await expect(page.getByText(title, { exact: true })).toHaveCount(0)
    })

    await test.step('once on, it shows on the first, middle and last slides', async () => {
      await showTitle(request, screenId)
      await page.reload()
      // First slide: its own layout (with the gama) still shows the title.
      await expect(shown(page, LYRICS[0])).toBeVisible({ timeout: 15000 })
      await expect(shown(page, KEY)).toBeVisible()
      await expect(shown(page, title)).toBeVisible()
      await navigate(request, 'next')
      await expect(shown(page, LYRICS[1])).toBeVisible()
      await expect(shown(page, title)).toBeVisible()
      // Last slide: its own layout (with the Amin) shows it too.
      await navigate(request, 'next')
      await expect(page.getByText(LYRICS[2]).last()).toBeVisible()
      await expect(shown(page, title)).toBeVisible()
    })

    await test.step('a numbered song: the title alone, or its songbook and number', async () => {
      await present(numbered, 1)
      await expect(shown(page, `La masa Ta ${stamp}`)).toBeVisible()
      await expect(page.getByText(/PDC 19|019 -/)).toHaveCount(0)

      await showTitle(request, screenId, { showNumber: true })
      await page.reload()
      await expect(shown(page, `PDC 19 · La masa Ta ${stamp}`)).toBeVisible({
        timeout: 15000,
      })
      await present(hymn, 1)
      await expect(shown(page, `12 · Cântare cu număr ${stamp}`)).toBeVisible()
    })
  } finally {
    await request.post('/api/presentation/stop')
    for (const id of [songId, numbered, hymn]) {
      await request.delete(`/api/songs/${id}`)
    }
    if (created) await request.delete(`/api/categories/${category.id}`)
    await request.delete(`/api/screens/${screenId}`)
  }
})

/** Where the drawn words and title are, in % of the screen's height. */
function drawn(page: Page, title: string) {
  return page.evaluate((title) => {
    const root = document.querySelector('[data-testid="screen-renderer-root"]')
    if (!root) return null
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const words: DOMRect[] = []
    let titleBox: DOMRect | null = null
    let color = ''
    while (walker.nextNode()) {
      const node = walker.currentNode
      const parent = node.parentElement
      const text = node.textContent?.trim()
      if (!text || !parent || parent.closest('[aria-hidden="true"]')) continue
      if (getComputedStyle(parent).visibility === 'hidden') continue
      // The next slide's words are its strip's, measured whole
      if (parent.closest('[data-testid="next-slide-strip"]')) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const box = range.getBoundingClientRect()
      if (text === title) {
        titleBox = box
        color = getComputedStyle(parent).color
      } else if (/verset/.test(text)) words.push(box)
    }
    if (!titleBox || words.length === 0) return null
    const share = (y: number) => (y / window.innerHeight) * 100
    const strip = root.querySelector('[data-testid="next-slide-strip"]')
    return {
      stripTop: strip ? share(strip.getBoundingClientRect().top) : null,
      color,
      titleTop: share(titleBox.top),
      titleBottom: share(titleBox.bottom),
      wordsBottom: share(Math.max(...words.map((box) => box.bottom))),
    }
  }, title)
}

const GOLD = 'rgb(244, 200, 106)'
const line = (n: number) => `verset${n} mă poartă pe aripi de har și iubire`
const verse = (lines: number) =>
  Array.from({ length: lines }, (_, i) => line(i)).join('<br>')

const VIEWPORTS = {
  primary: { width: 1280, height: 720 },
  stage: { width: 1280, height: 720 },
  livestream: { width: 1080, height: 420 },
  kiosk: { width: 720, height: 1280 },
}

for (const [type, viewport] of Object.entries(VIEWPORTS)) {
  test(`on a ${type} screen a title turned on while a song is live shows at once at the bottom, in the reference's gold, clear of the words`, async ({
    page,
    request,
  }) => {
    const title = `Titlul ${type} ${Date.now()}`
    const screenId = await createScreen(request, type)
    const response = await request.post('/api/songs', {
      data: {
        title,
        keyLine: KEY,
        // A long verse, a short one, and a long last one with its Amin
        slides: [verse(9), verse(1), `${verse(9)}<br>Amin`].map(
          (content, sortOrder) => ({ content: `<p>${content}</p>`, sortOrder }),
        ),
      },
    })
    expect(response.status()).toBe(201)
    const songId = (await response.json()).data.id as number
    const expectClear = async (where: string) => {
      await expect
        .poll(() => drawn(page, title), { message: where, timeout: 15000 })
        .toMatchObject({ color: GOLD })
      // Once the slide has settled, so a line on its way is not measured
      await expect
        .poll(
          async () => {
            const now = await drawn(page, title)
            // 0.5%: the last line's box is taller than its letters
            return !!now && now.wordsBottom <= now.titleTop + 0.5
          },
          { message: `${where}: words above the title`, timeout: 10000 },
        )
        .toBe(true)
      const at = await drawn(page, title)
      expect(at?.titleTop, where).toBeGreaterThan(65)
      expect(at?.titleBottom, where).toBeLessThanOrEqual(100)
    }

    try {
      await page.setViewportSize(viewport)
      const configs = await songConfig(request, screenId)
      const reference = configs.bible.referenceText.style.color
      expect(configs.song.songTitle.style.color).toBe(reference)
      expect(configs.song.songKey.style.color).toBe(reference)
      expect(configs.song_first_slide.songKey.style.color).toBe(reference)

      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      await page.goto(`/screen/${screenId}`)
      await expect(page.getByText('verset0').last()).toBeVisible({
        timeout: 15000,
      })
      await showTitle(request, screenId)
      await expectClear('first slide, no reload')
      await navigate(request, 'next')
      await expectClear('short middle slide')
      await navigate(request, 'next')
      await expectClear('last slide')
      await page.reload()
      await expectClear('after a reload')

      // With the next slide's strip on, the title sits above it, and stays there
      // on the last slide, which has no strip to show
      await showStrip(request, screenId)
      const lastTop = async () => (await drawn(page, title))?.titleTop ?? 100
      await expect.poll(lastTop, { timeout: 15000 }).toBeLessThan(78)
      const settled = await lastTop()
      for (const where of ['short slide', 'first slide']) {
        await navigate(request, 'prev')
        await expect(page.getByTestId('next-slide-strip')).toBeVisible()
        await expectClear(`${where}, with the strip`)
        const at = await drawn(page, title)
        expect(at?.stripTop, where).toBeGreaterThan(70)
        expect(at?.titleBottom, where).toBeLessThanOrEqual(
          (at?.stripTop as number) + 0.5,
        )
        expect(Math.abs((at?.titleTop as number) - settled)).toBeLessThan(0.5)
      }
    } finally {
      await request.post('/api/presentation/stop')
      await request.delete(`/api/songs/${songId}`)
      await request.delete(`/api/screens/${screenId}`)
    }
  })
}

test('the words keep clear of a title placed over them, also with chords and at the top', async ({
  page,
  request,
}) => {
  const title = `Titlul peste versuri ${Date.now()}`
  const screenId = await createScreen(request)
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: [
        {
          content: `<p>${verse(6)}</p>`,
          sortOrder: 0,
          chords: [
            { wordIndex: 0, chord: 'Am' },
            { wordIndex: 40, chord: 'G' },
          ],
        },
      ],
    },
  })
  expect(response.status()).toBe(201)
  const songId = (await response.json()).data.id as number
  const edge = (value: number) => ({ enabled: true, value, unit: '%' })
  const place = (top: number, bottom: number) => ({
    constraints: {
      top: edge(top),
      right: edge(6),
      bottom: edge(bottom),
      left: edge(6),
    },
  })
  const boxes = () =>
    page.evaluate((title) => {
      const all = [
        ...document.querySelectorAll(
          '[data-line], [data-testid="chorded-text"]',
        ),
      ]
      const visible = all.filter(
        (element) => getComputedStyle(element).visibility !== 'hidden',
      )
      const of = (match: (text: string) => boolean) =>
        visible
          .filter((element) => match(element.textContent ?? ''))
          .map((element) => element.getBoundingClientRect())
      const words = of((text) => text.includes('verset'))
      const [box] = of((text) => text.trim() === title)
      if (!box || words.length === 0) return null
      return {
        above: Math.max(...words.map((word) => word.bottom)) <= box.top + 4,
        below: Math.min(...words.map((word) => word.top)) >= box.bottom - 4,
      }
    }, title)

  try {
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await showTitle(request, screenId, place(78, 14))
    await page.goto(`/screen/${screenId}`)
    await expect.poll(boxes, { timeout: 15000 }).toMatchObject({ above: true })
    await showTitle(request, screenId, place(12, 80))
    await expect.poll(boxes, { timeout: 15000 }).toMatchObject({ below: true })

    const shows = await request.post('/api/screens', {
      data: {
        id: screenId,
        name: 'E2E SongTitle chords',
        type: 'primary',
        showChords: true,
      },
    })
    expect(shows.ok()).toBeTruthy()
    await showTitle(request, screenId, place(78, 14))
    // The words are drawn with their chords, the last line's one included
    await expect(page.locator('[data-chord="Am"]')).toBeVisible({
      timeout: 15000,
    })
    await expect(page.locator('[data-chord="G"]')).toBeVisible()
    await expect.poll(boxes, { timeout: 15000 }).toMatchObject({ above: true })
  } finally {
    await request.post('/api/presentation/stop')
    await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/screens/${screenId}`)
  }
})

test("one switch in the preview's editor shows the title, also from the first slide", async ({
  page,
  request,
  context,
}) => {
  const before = (await (await request.get('/api/screens')).json()).data.find(
    (each: { isPreviewScreen: boolean }) => each.isPreviewScreen,
  )
  const name = `E2E SongTitle editor ${Date.now()}`
  const saved = await request.post('/api/screens', {
    data: { name, type: 'primary', isPreviewScreen: true },
  })
  const screenId = (await saved.json()).data.id as number
  const title = `Titlul din editor ${Date.now()}`
  const songId = await createSong(request, title)
  try {
    // Its first slide has a key: the editor opens on "first slide"
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    const projector = await context.newPage()
    await projector.goto(`/screen/${screenId}`)
    await expect(shown(projector, LYRICS[0])).toBeVisible({ timeout: 15000 })
    await expect(shown(projector, title)).toHaveCount(0)

    await page.goto(`/songs/${songId}`)
    await page.getByTestId('preview-screen-picker').first().click()
    await page.getByTestId(`preview-screen-edit-${screenId}`).click()
    const editor = page.getByTestId('quick-screen-edit')
    const canvasTitle = editor.getByTestId('screen-editor-canvas-songTitle')
    const toggle = editor.getByTestId('screen-editor-show-song-title')
    await expect(toggle).toBeVisible({ timeout: 15000 })
    await expect(toggle).not.toBeChecked()
    await expect(canvasTitle).toHaveCount(0)
    await toggle.click()
    await expect(canvasTitle).toBeVisible()
    await expect(canvasTitle).toHaveText(/\S/)
    // On a phone too, the whole title fits in its box
    const desktop = page.viewportSize() as { width: number; height: number }
    await page.setViewportSize({ width: 390, height: 844 })
    await expect
      .poll(() =>
        canvasTitle.evaluate((box) => {
          const { top, bottom, width } = box.getBoundingClientRect()
          const texts = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
          const lines: DOMRect[] = []
          while (texts.nextNode()) {
            const text = texts.currentNode
            const parent = text.parentElement as Element
            if (getComputedStyle(parent).visibility === 'hidden') continue
            const range = document.createRange()
            range.selectNodeContents(text)
            lines.push(...range.getClientRects())
          }
          return (
            width < 390 &&
            lines.length > 0 &&
            // 2 px: a line's box is a little taller than its letters
            lines.every((l) => l.top >= top - 2 && l.bottom <= bottom + 2)
          )
        }),
      )
      .toBe(true)
    await page.setViewportSize(desktop)
    await editor.getByTestId('screen-editor-save').click()

    await expect(shown(projector, title)).toBeVisible({ timeout: 15000 })
    await projector.reload()
    await expect(shown(projector, title)).toBeVisible({ timeout: 15000 })
    await navigate(request, 'next')
    await expect(shown(projector, LYRICS[1])).toBeVisible()
    await expect(shown(projector, title)).toBeVisible()

    // Above the next slide's strip in the editor too, and a click there only
    // selects it: there is nothing to save
    await showStrip(request, screenId)
    await page.reload()
    await page.getByTestId('preview-screen-picker').first().click()
    await page.getByTestId(`preview-screen-edit-${screenId}`).click()
    const movable = editor.getByTestId('screen-editor-canvas-songTitle')
    const strip = editor.getByTestId('screen-editor-canvas-nextSlide')
    await expect(strip).toBeVisible({ timeout: 15000 })
    const bottomOf = async (box: typeof strip) => {
      const at = await box.boundingBox()
      return at ? at.y + at.height : Number.NaN
    }
    expect(await bottomOf(movable)).toBeLessThanOrEqual(
      ((await strip.boundingBox())?.y ?? 0) + 1,
    )
    await movable.click()
    await expect(editor.getByTestId('screen-editor-save')).toBeDisabled()
  } finally {
    await request.post('/api/presentation/stop')
    await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/screens/${screenId}`)
    if (before) {
      await request.post('/api/screens', {
        data: {
          id: before.id,
          name: before.name,
          type: before.type,
          isPreviewScreen: true,
        },
      })
    }
  }
})
