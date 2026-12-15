import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Hiding a song (Esc) fades its lyrics and its "Amin" out together, on the
 * projection and in the Control Room preview. A screen whose lyrics were set
 * to fade out in 150 ms kept the factory 400 ms on its Amin, saved when the
 * Amin was added: the lyrics went first and the Amin stayed on after them.
 * The Amin, the key and the title now leave with the lyrics' exit; how they
 * come in stays their own. The screens' settings are changed in the browser
 * only.
 */

const STAMP = Date.now()
const LYRIC = `Ultima strofă de încheiere ${STAMP}`
const AMEN = 'Amin!'
const FAST_FADE = {
  type: 'fade',
  duration: 150,
  delay: 0,
  easing: 'cubic-bezier(0.32, 0, 0.67, 0)',
}
/** One frame at 60 Hz, with room for a frame that runs late. */
const FRAME_MS = 20
/** Visible: anything above this opacity can be seen on a projector. */
const SEEN = 0.02

interface Frame {
  ms: number
  lyrics: number
  amen: number
}

/** Serves the screen with fast lyrics transitions and the Amin's factory ones. */
async function serveFastLyrics(page: Page, screenId: number) {
  await page.route(`**/api/screens/${screenId}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    const configs = body.data.contentConfigs
    for (const kind of ['song', 'song_last_slide']) {
      configs[kind].mainText = {
        ...configs[kind].mainText,
        animationOut: FAST_FADE,
        slideTransitionOut: FAST_FADE,
      }
    }
    configs.song_last_slide.amen = {
      ...configs.song_last_slide.amen,
      hidden: false,
      text: '',
    }
    await route.fulfill({ response, json: body })
  })
}

/** The screen the Control Room previews: the flagged one, else the first primary. */
async function previewScreenId(request: APIRequestContext): Promise<number> {
  const screens: {
    id: number
    type: string
    isPreviewScreen: boolean
    sortOrder: number
  }[] = (await (await request.get('/api/screens')).json()).data
  const screen =
    screens.find((s) => s.isPreviewScreen) ??
    screens
      .filter((s) => s.type === 'primary')
      .sort((a, b) => a.sortOrder - b.sortOrder)[0]
  return screen.id
}

/**
 * Puts `drawnOpacity(root, text)` on the page: the opacity a text is drawn
 * with (its own times its ancestors'), 0 when it is not drawn.
 */
async function installOpacityReader(page: Page) {
  await page.addInitScript(() => {
    Object.assign(window, {
      drawnOpacity: (root: string, text: string) => {
        const scope = document.querySelector(root)
        const drawn = [...(scope?.querySelectorAll<HTMLElement>('*') ?? [])]
          .filter(
            (element) =>
              element.textContent?.trim() === text &&
              ![...element.children].some((child) =>
                child.textContent?.includes(text),
              ) &&
              getComputedStyle(element).visibility !== 'hidden',
          )
          .map((element) => {
            let opacity = 1
            for (let el: Element | null = element; el; el = el.parentElement)
              opacity *= Number(getComputedStyle(el).opacity)
            return opacity
          })
        return Math.max(0, ...drawn)
      },
    })
  })
}

type OpacityReader = (root: string, text: string) => number

/** Both texts' drawn opacity now, rounded. */
function sampleOnce(page: Page, root: string) {
  return page.evaluate(
    ({ root, lyric, amen }) => {
      const read = (window as unknown as { drawnOpacity: OpacityReader })
        .drawnOpacity
      const round = (value: number) => Math.round(value * 100) / 100
      return { lyrics: round(read(root, lyric)), amen: round(read(root, amen)) }
    },
    { root, lyric: LYRIC, amen: AMEN },
  )
}

/** The opacity each text is drawn with, frame by frame, until both are gone. */
function sampleFrames(page: Page, root: string): Promise<Frame[]> {
  return page.evaluate(
    ({ root, lyric, amen }) =>
      new Promise<Frame[]>((resolve, reject) => {
        const read = (window as unknown as { drawnOpacity: OpacityReader })
          .drawnOpacity
        const frames: Frame[] = []
        const start = performance.now()
        const sample = () => {
          const frame = {
            ms: performance.now() - start,
            lyrics: read(root, lyric),
            amen: read(root, amen),
          }
          frames.push(frame)
          if (frames.length > 3 && frame.lyrics === 0 && frame.amen === 0)
            resolve(frames)
          else if (frame.ms > 3000)
            reject(new Error('the lyrics or the Amin never went'))
          else requestAnimationFrame(sample)
        }
        sample()
      }),
    { root, lyric: LYRIC, amen: AMEN },
  )
}

const SURFACES = [
  {
    name: 'the projection',
    root: '[data-testid="screen-renderer-root"]',
    url: (screenId: number) => `/screen/${screenId}`,
  },
  {
    name: 'the Control Room preview',
    root: '[data-testid="live-preview"]',
    url: () => '/present',
  },
]

test.describe('Hiding a song fades its lyrics and its Amin together', () => {
  let screenId: number
  let songId: number

  test.beforeAll(async ({ request }) => {
    const screen = await request.post('/api/screens', {
      data: { name: `E2E Amin with the lyrics ${STAMP}`, type: 'primary' },
    })
    expect(screen.ok()).toBeTruthy()
    screenId = (await screen.json()).data.id
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Amin with the lyrics ${STAMP}`,
        slides: [
          { content: '<p>Prima strofă</p>', sortOrder: 0 },
          { content: `<p>${LYRIC}</p><p>${AMEN}</p>`, sortOrder: 1 },
        ],
      },
    })
    expect(song.ok()).toBeTruthy()
    songId = (await song.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await request.post('/api/presentation/show')
    await request.delete(`/api/screens/${screenId}`)
    await request.delete(`/api/songs/${songId}`)
  })

  for (const surface of SURFACES) {
    test(`on ${surface.name}: Esc starts both fades on one frame and ends them together`, async ({
      page,
      request,
    }) => {
      const shownScreen =
        surface.name === 'the projection'
          ? screenId
          : await previewScreenId(request)
      await serveFastLyrics(page, shownScreen)
      await installOpacityReader(page)
      await request.post('/api/presentation/show')
      const presented = await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 1 },
      })
      expect(presented.ok()).toBeTruthy()
      await page.setViewportSize({ width: 1400, height: 900 })
      await page.goto(surface.url(screenId))
      const root = page.locator(surface.root)
      await expect(root.getByText(LYRIC, { exact: true }).last()).toBeVisible()
      await expect(root.getByText(AMEN, { exact: true }).last()).toBeVisible()
      // Both have finished coming in
      await expect
        .poll(() => sampleOnce(page, surface.root))
        .toEqual({ lyrics: 1, amen: 1 })

      const sampling = sampleFrames(page, surface.root)
      // Esc, from the control window: the presentation is hidden
      const hidden = await request.post('/api/presentation/clear')
      expect(hidden.ok()).toBeTruthy()
      const frames = await sampling

      const lyricsLeave = frames.find((f) => f.lyrics < 0.98)
      const amenLeaves = frames.find((f) => f.amen < 0.98)
      const lyricsGone = frames.find((f) => f.lyrics <= SEEN)
      const amenGone = frames.find((f) => f.amen <= SEEN)
      if (!lyricsLeave || !amenLeaves || !lyricsGone || !amenGone) {
        throw new Error('the lyrics or the Amin did not fade out')
      }
      test.info().annotations.push({
        type: 'fade',
        description: JSON.stringify({
          lyricsLeave: lyricsLeave.ms,
          amenLeaves: amenLeaves.ms,
          lyricsGone: lyricsGone.ms,
          amenGone: amenGone.ms,
        }),
      })
      expect(
        Math.abs(lyricsLeave.ms - amenLeaves.ms),
        'the fades start on the same frame',
      ).toBeLessThanOrEqual(FRAME_MS)
      expect(
        Math.abs(lyricsGone.ms - amenGone.ms),
        'the lyrics and the Amin are gone on the same frame',
      ).toBeLessThanOrEqual(FRAME_MS)
      expect(
        frames.filter((f) => f.amen > SEEN !== f.lyrics > SEEN),
        'no frame shows one without the other',
      ).toHaveLength(0)
    })
  }
})
