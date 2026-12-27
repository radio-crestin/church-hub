import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  backgroundOpacity,
  sampleTransition,
  type TransitionFrame,
} from './helpers/sample-transition'

/**
 * A slide in another template (a program's reading in its own theme, then a
 * song in the screen's) replaces the slide instead of restyling it: the old
 * slide fades out still drawn in its own template, then the new one fades in
 * in its own. The reading's template is red, so a red background under the
 * song, or a black one under the reading, means a slide was drawn in the
 * other one's template mid-transition. Between the two the screen is black:
 * the page behind it is light in the light theme, a flash in a dark room.
 * One that comes just as a fade ends shows too, however busy the computer.
 */

const RED = 'rgb(255, 0, 0)'
const BLACK = 'rgb(0, 0, 0)'
const READING = 'Domnul este Păstorul meu: nu voi duce lipsă de nimic.'
const ROOT = '[data-testid="screen-renderer-root"]'

interface Template {
  id: number
  bundledKey: string | null
  layouts: Record<string, Record<string, unknown>>
}

/** A copy of Classic whose every slide kind has a red background. */
async function redTemplate(request: APIRequestContext): Promise<number> {
  const all = (await (await request.get('/api/slide-templates')).json())
    .data as Template[]
  const classic = all.find((t) => t.bundledKey === 'classic') as Template
  const copy = (
    await (
      await request.post('/api/slide-templates', {
        data: { name: `E2E Reading theme ${Date.now()}`, fromId: classic.id },
      })
    ).json()
  ).data as Template
  const layouts = Object.fromEntries(
    Object.entries(copy.layouts).map(([kind, layout]) => [
      kind,
      {
        ...layout,
        background: { type: 'color', color: '#ff0000', opacity: 1 },
      },
    ]),
  )
  const saved = await request.put(`/api/slide-templates/${copy.id}`, {
    data: { layouts },
  })
  expect(saved.ok()).toBe(true)
  return copy.id
}

/**
 * Waits until the slide showing `text` has finished coming in: fully opaque
 * (its fade starts two frames after it is drawn), and nothing still moving.
 */
async function atRest(page: Page, text: string): Promise<void> {
  const slide = page
    .locator(ROOT)
    .locator('[data-style-anchor]', { hasText: text })
    .last()
  await expect
    .poll(() =>
      slide.evaluate((anchor) => {
        let opacity = 1
        for (let el: Element | null = anchor; el; el = el.parentElement)
          opacity *= Number(getComputedStyle(el).opacity)
        return { opacity, moving: document.getAnimations().length }
      }),
    )
    .toEqual({ opacity: 1, moving: 0 })
}

function readingBody(templateId: number) {
  return {
    entries: [
      {
        id: 9300,
        personName: '',
        reference: 'Psalmii 23:1',
        bookCode: 'PSA',
        bookName: 'Psalmii',
        startChapter: 23,
        startVerse: 1,
        endChapter: 23,
        endVerse: 1,
        text: READING,
        sortOrder: 0,
      },
    ],
    currentEntryIndex: 0,
    templateId,
  }
}

/**
 * The page's timers of `ms` to a second wait from now on, and `release` runs those due at once: how a busy computer
 * catches up after it stalled. Longer ones (a request's time limit) aren't due yet.
 */
async function holdTimers(page: Page) {
  await page.addInitScript(() => {
    const realSet = window.setTimeout.bind(window)
    const realClear = window.clearTimeout.bind(window)
    const held = new Map<unknown, () => void>()
    const timers = { from: Number.POSITIVE_INFINITY, held }
    Object.assign(window, { heldTimers: timers })
    window.setTimeout = ((run: () => void, ms = 0, ...rest: unknown[]) => {
      if (ms < timers.from || ms > 1000) return realSet(run, ms, ...rest)
      const id = realSet(() => {}, 0)
      held.set(id, run)
      return id
    }) as typeof window.setTimeout
    window.clearTimeout = ((id?: number) => {
      held.delete(id)
      realClear(id)
    }) as typeof window.clearTimeout
  })
  type Held = { heldTimers: { from: number; held: Map<unknown, () => void> } }
  const hold = (ms: number) =>
    page.evaluate((from) => {
      ;(window as unknown as Held).heldTimers.from = from
    }, ms)
  const count = () =>
    page.evaluate(() => (window as unknown as Held).heldTimers.held.size)
  const release = () =>
    page.evaluate(() => {
      const timers = (window as unknown as Held).heldTimers
      timers.from = Number.POSITIVE_INFINITY
      const due = [...timers.held.values()]
      timers.held.clear()
      for (const run of due) run()
    })
  return { hold, count, release }
}

/** Old and new are never on screen together, text or background. */
function expectNoOverlap(
  frames: TransitionFrame[],
  old: (f: TransitionFrame) => number,
  next: (f: TransitionFrame) => number,
) {
  for (const frame of frames) {
    expect(
      old(frame) > 0.02 && next(frame) > 0.02,
      `old and new together at ${Math.round(frame.ms)} ms`,
    ).toBe(false)
  }
}

/** The colours under the backgrounds while none of them covers the screen. */
function seenBetween(frames: TransitionFrame[]) {
  const between = frames.filter((frame) =>
    frame.backgrounds.every((layer) => layer.opacity < 0.98),
  )
  expect(between.length).toBeGreaterThan(0)
  return [...new Set(between.map((frame) => frame.behind))]
}

test.describe('A slide in another template replaces the slide', () => {
  let screenId: number | undefined
  let songId: number | undefined
  let templateId: number | undefined
  const lyric = `Strofa în tema ecranului ${Date.now()}`

  test.beforeAll(async ({ request }) => {
    templateId = await redTemplate(request)
    const screen = await request.post('/api/screens', {
      data: { name: `E2E Template handoff ${Date.now()}`, type: 'primary' },
    })
    expect(screen.ok()).toBeTruthy()
    screenId = (await screen.json()).data.id
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Template handoff ${Date.now()}`,
        slides: [{ content: lyric, sortOrder: 0 }],
      },
    })
    expect(song.ok()).toBeTruthy()
    songId = (await song.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop').catch(() => {})
    if (screenId) await request.delete(`/api/screens/${screenId}`)
    if (songId) await request.delete(`/api/songs/${songId}`)
    if (templateId) await request.delete(`/api/slide-templates/${templateId}`)
  })

  test('back to the song just as its fade before a reading ends: the song shows, in the same moment', async ({
    page,
    request,
  }) => {
    const showSong = () =>
      request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
    await request.post('/api/presentation/stop')
    const timers = await holdTimers(page)
    const socket = page.waitForEvent('websocket')
    await page.goto(`/screen/${screenId}`)
    await expect(page.locator(ROOT)).toBeVisible()
    await showSong()
    await expect(page.locator(ROOT).getByText(lyric).last()).toBeVisible()
    await atRest(page, lyric)

    // The song fades out before the reading, and the fade's end is held.
    await timers.hold(100)
    await request.post('/api/presentation/temporary-versete-tineri', {
      data: readingBody(templateId as number),
    })
    const leaving = page.locator(`${ROOT} [aria-hidden="true"]`, {
      has: page.locator('[data-style-anchor]', { hasText: lyric }),
    })
    await expect(leaving).toBeAttached()
    // The reading's own template is there too: only then is the song a new kind of slide the moment it comes.
    await expect(page.getByTestId('screen-background-behind')).toBeAttached()
    // The song again: the page is told, and that is held too.
    await timers.hold(0)
    const before = await timers.count()
    const told = (await socket).waitForEvent('framereceived', {
      predicate: ({ payload }) => {
        const { type, payload: state } = JSON.parse(String(payload))
        return (
          type === 'presentation_state' &&
          state.temporaryContent?.type === 'song'
        )
      },
    })
    await Promise.all([told, showSong()])
    await expect.poll(timers.count).toBeGreaterThan(before)
    await timers.release()
    await atRest(page, lyric)
    await expect(leaving).toHaveCount(0)
  })

  test('a song, a reading in its own theme, and back: each fades out in its own template, through black', async ({
    page,
    request,
  }) => {
    await request.post('/api/presentation/stop')
    await page.goto(`/screen/${screenId}`)
    await expect(page.locator(ROOT)).toBeVisible()
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await expect(page.locator(ROOT).getByText(lyric).last()).toBeVisible()
    await atRest(page, lyric)

    // The song leaves in the screen's template: no red under it.
    const toReading = await sampleTransition(page, {
      root: ROOT,
      texts: [lyric, READING],
      settledText: READING,
      path: '/api/presentation/temporary-versete-tineri',
      body: readingBody(templateId as number),
    })
    const song = (f: TransitionFrame) => f.texts[0]
    const reading = (f: TransitionFrame) => f.texts[1]
    const red = (f: TransitionFrame) => backgroundOpacity(f, RED)
    const songFrames = toReading.filter((f) => song(f) > 0.02)
    expect(songFrames, 'the song was seen leaving').not.toHaveLength(0)
    for (const frame of songFrames) {
      expect(red(frame), `red under the song at ${frame.ms} ms`).toBe(0)
    }
    expectNoOverlap(toReading, song, (f) => Math.max(reading(f), red(f)))
    expect(red(toReading[toReading.length - 1])).toBe(1)
    expect(seenBetween(toReading)).toEqual([BLACK])
    await atRest(page, READING)

    // The reading leaves in its own template: red until it is gone.
    const toSong = await sampleTransition(page, {
      root: ROOT,
      texts: [READING, lyric],
      settledText: lyric,
      path: '/api/presentation/temporary-song',
      body: { songId, slideIndex: 0 },
    })
    const leavingReading = (f: TransitionFrame) => f.texts[0]
    const newSong = (f: TransitionFrame) => f.texts[1]
    const readingFrames = toSong.filter((f) => leavingReading(f) > 0.02)
    expect(readingFrames, 'the reading was seen leaving').not.toHaveLength(0)
    for (const frame of readingFrames) {
      expect(
        red(frame),
        `the reading lost its theme at ${frame.ms} ms`,
      ).toBeGreaterThan(leavingReading(frame) - 0.35)
    }
    expectNoOverlap(toSong, (f) => Math.max(leavingReading(f), red(f)), newSong)
    expect(red(toSong[toSong.length - 1])).toBe(0)
    expect(seenBetween(toSong)).toEqual([BLACK])

    // A see-through slide keeps showing what is behind the screen.
    const { contentConfigs } = (
      await (await request.get(`/api/screens/${screenId}`)).json()
    ).data
    for (const kind of ['song', 'song_first_slide', 'song_last_slide']) {
      const saved = await request.put(
        `/api/screens/${screenId}/config/${kind}`,
        {
          data: {
            config: {
              ...contentConfigs[kind],
              background: { type: 'transparent', opacity: 1 },
            },
          },
        },
      )
      expect(saved.ok()).toBe(true)
    }
    await expect(
      page.locator(`${ROOT} [data-testid="screen-background"]`),
    ).toHaveCount(0)
    const fromSeeThrough = await sampleTransition(page, {
      root: ROOT,
      texts: [READING],
      settledText: READING,
      path: '/api/presentation/temporary-versete-tineri',
      body: readingBody(templateId as number),
    })
    expect(fromSeeThrough.map((frame) => frame.behind)).not.toContain(BLACK)
  })
})
