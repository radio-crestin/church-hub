import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Factory transitions (T-112, made per screen type in T-158, calmer in #271,
 * a smooth dissolve since #348): every text element of a new screen gets its
 * screen type's transitions, in on a strong ease-out and out on a gentle
 * ease-in, and the projected screen plays them so on a verse change: the old
 * verse eases out (300 ms) while the new one starts slowly and settles
 * (600 ms), so the two meet faint and the new one fades in visibly. The stage
 * display cuts, so the singers read each line at once.
 */

const SCREEN_TYPES = ['primary', 'stage', 'livestream', 'kiosk'] as const
/** The factory design's fonts (T-091): the same on every OS, with ă ș ț. */
const BUNDLED_FONTS = ['Fira Sans', 'Montserrat']
const EASE_ENTER = 'cubic-bezier(0.23, 1, 0.32, 1)'
const EASE_EXIT = 'cubic-bezier(0.32, 0, 0.67, 0)'
const EASE_SLIDE_IN = 'cubic-bezier(0.65, 0, 0.35, 1)'
const EASE_SLIDE_OUT = 'cubic-bezier(0.45, 0, 0.55, 1)'
const fade = (duration: number, easing: string) => ({
  type: 'fade',
  duration,
  delay: 0,
  easing,
})
const cut = { type: 'none', duration: 0, delay: 0, easing: 'ease-in-out' }
const dissolve = (
  show: number,
  hide: number,
  slideIn: number,
  slideOut: number,
) => ({
  animationIn: fade(show, EASE_ENTER),
  animationOut: fade(hide, EASE_EXIT),
  slideTransitionIn: fade(slideIn, EASE_SLIDE_IN),
  slideTransitionOut: fade(slideOut, EASE_SLIDE_OUT),
})
const FACTORY: Record<
  (typeof SCREEN_TYPES)[number],
  Record<string, unknown>
> = {
  primary: dissolve(450, 400, 600, 300),
  kiosk: dissolve(450, 400, 600, 300),
  livestream: dissolve(350, 300, 500, 250),
  stage: {
    animationIn: cut,
    animationOut: cut,
    slideTransitionIn: cut,
    slideTransitionOut: cut,
  },
}
const VERSES = [
  'Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu.',
  'Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume ca să judece lumea.',
]

interface Transition {
  type: string
  duration: number
  easing: string
}

async function createScreen(request: APIRequestContext, type: string) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E Transitions ${type} ${Date.now()}`, type },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as { id: number }
}

function presentVerse(request: APIRequestContext, index: number) {
  return request.post('/api/presentation/temporary-bible', {
    data: {
      verseId: 9000 + index,
      reference: `Ioan 3:${16 + index}`,
      text: VERSES[index],
      translationAbbreviation: 'VDC',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      bookCode: 'JHN',
      chapter: 3,
      currentVerseIndex: 15 + index,
    },
  })
}

interface Frame {
  /** When the frame was sampled (performance.now(), ms). */
  at: number
  /** How opaque each text looks: its opacity times its ancestors' (0 when not on the page). */
  opacities: number[]
  /** Every inline CSS transition on the page. */
  transitions: string[]
}

/**
 * Samples every frame from before `action` runs until each of `texts` has
 * held its `settled` opacity for 20 frames (or 10 s). The sampler is running
 * before the change is sent, and it waits for the change however long it
 * takes to arrive: a fixed window opened by an unawaited evaluate saw no fade
 * on a slower machine (T-151).
 */
async function sampleDuring(
  page: Page,
  texts: string[],
  settled: number[],
  action: () => Promise<unknown>,
): Promise<Frame[]> {
  await page.evaluate(
    ({ texts, settled }) =>
      new Promise<void>((started) => {
        const opacityOf = (text: string) => {
          const anchor = [
            ...document.querySelectorAll<HTMLElement>('[data-style-anchor]'),
          ].find((element) => element.textContent?.includes(text))
          let opacity = anchor ? 1 : 0
          for (let el = anchor ?? null; el; el = el.parentElement) {
            opacity *= Number(getComputedStyle(el).opacity)
          }
          return opacity
        }
        const frames: Frame[] = []
        let settledFrames = 0
        const end = performance.now() + 10_000
        ;(window as unknown as { __frames: Promise<Frame[]> }).__frames =
          new Promise((resolve) => {
            const sample = () => {
              const opacities = texts.map(opacityOf)
              frames.push({
                at: performance.now(),
                opacities,
                transitions: [
                  ...document.querySelectorAll<HTMLElement>(
                    '[style*="transition"]',
                  ),
                ].map((element) => element.style.transition),
              })
              const atRest = opacities.every((o, i) => o === settled[i])
              settledFrames = atRest ? settledFrames + 1 : 0
              if (settledFrames >= 20 || performance.now() > end) {
                resolve(frames)
              } else requestAnimationFrame(sample)
            }
            sample()
            started()
          })
      }),
    { texts, settled },
  )
  await action()
  return page.evaluate(
    () => (window as unknown as { __frames: Promise<Frame[]> }).__frames,
  )
}

/** Each frame's opacity of `texts`, from before `action` until they settle. */
async function sampleOpacitiesDuring(
  page: Page,
  texts: string[],
  settled: number[],
  action: () => Promise<unknown>,
) {
  const frames = await sampleDuring(page, texts, settled, action)
  return frames.map((frame) => frame.opacities)
}

/** How opaque the slide text containing `text` looks. */
function opacityOf(page: Page, text: string) {
  return page.evaluate((text) => {
    const anchor = [
      ...document.querySelectorAll<HTMLElement>('[data-style-anchor]'),
    ].find((element) => element.textContent?.includes(text))
    let opacity = anchor ? 1 : 0
    for (let el = anchor ?? null; el; el = el.parentElement) {
      opacity *= Number(getComputedStyle(el).opacity)
    }
    return opacity
  }, text)
}

const isFading = (opacity: number) => opacity > 0.05 && opacity < 0.95

test.describe('Calm slide transitions', () => {
  const created: number[] = []
  let songId: number | undefined

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop').catch(() => {})
    for (const id of created) {
      await request.delete(`/api/screens/${id}`).catch(() => {})
    }
    if (songId) await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  test('every new screen type gets its factory transitions and only bundled fonts on every text', async ({
    request,
  }) => {
    for (const type of SCREEN_TYPES) {
      const screen = await createScreen(request, type)
      created.push(screen.id)
      const response = await request.get(`/api/screens/${screen.id}`)
      const configs = (await response.json()).data.contentConfigs as Record<
        string,
        Record<string, Record<string, Transition> | unknown>
      >
      let checked = 0
      for (const [contentType, config] of Object.entries(configs)) {
        for (const [name, element] of Object.entries(config)) {
          const font = (element as { style?: { fontFamily: string } })?.style
            ?.fontFamily
          if (font !== undefined) {
            expect(BUNDLED_FONTS, `${type} ${contentType} font`).toContain(font)
          }
          const fields = element as Record<string, Transition> | null
          if (!fields?.animationIn) continue
          for (const [key, transition] of Object.entries(FACTORY[type])) {
            expect(
              fields[key],
              `${type} ${contentType}.${name}.${key}`,
            ).toEqual(transition)
          }
          checked++
        }
      }
      expect(checked, type).toBeGreaterThan(5)
    }
  })

  test('a song, then a verse: the song fades out, then the verse fades in; the next verse dissolves', async ({
    page,
    request,
  }) => {
    const lyric = `Cât de mare ești Tu, Doamne ${Date.now()}`
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Transitions Song ${Date.now()}`,
        slides: [
          { content: 'Prima strofă', sortOrder: 0 },
          { content: lyric, sortOrder: 1 },
          { content: 'Ultima strofă', sortOrder: 2 },
        ],
      },
    })
    expect(song.ok()).toBeTruthy()
    songId = (await song.json()).data.id as number
    const screen = await createScreen(request, 'primary')
    created.push(screen.id)
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 1 },
    })
    await page.goto(`/screen/${screen.id}`)
    const shown = page.getByText(lyric).last()
    await expect(shown).toBeVisible()
    // The factory design draws in the bundled webfont (T-091), Latin and
    // Latin Extended (ă ș ț) both loaded, not a system fallback.
    expect(
      await shown.evaluate((element) => getComputedStyle(element).fontFamily),
    ).toMatch(/^["']?Fira Sans["']?,/)
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts]
            .filter(
              (face) =>
                face.status === 'loaded' &&
                face.family.replace(/["']/g, '') === 'Fira Sans',
            )
            .map((face) => face.unicodeRange.split(',')[0].trim()),
        ),
      )
      .toEqual(expect.arrayContaining(['U+0-FF', 'U+100-2BA']))
    // Its entrance done before the change is sampled.
    await expect.poll(() => opacityOf(page, lyric)).toBe(1)

    const frames = await sampleOpacitiesDuring(
      page,
      [lyric, VERSES[0]],
      [0, 1],
      async () => expect((await presentVerse(request, 0)).ok()).toBeTruthy(),
    )

    expect(
      frames.some(([song]) => isFading(song)),
      'song fades out',
    ).toBe(true)
    expect(
      frames.some(([, verse]) => isFading(verse)),
      'verse fades in',
    ).toBe(true)
    // Never on screen together: the verse comes in once the song is gone.
    expect(
      frames.some(([song, verse]) => song > 0 && verse > 0),
      'they never cross',
    ).toBe(false)
    expect(frames.at(-1)).toEqual([0, 1])

    // The next verse dissolves: the old one eases out, the new one starts
    // slowly and settles, and the two meet faint.
    const verses = await sampleDuring(
      page,
      [VERSES[0], VERSES[1]],
      [0, 1],
      async () => expect((await presentVerse(request, 1)).ok()).toBeTruthy(),
    )
    const seen = [
      ...new Set(verses.flatMap((frame) => frame.transitions)),
    ].join(' | ')
    expect(seen).toContain(`600ms ${EASE_SLIDE_IN}`)
    expect(seen).toContain(`300ms ${EASE_SLIDE_OUT}`)
    const overlap = Math.max(
      ...verses.map(({ opacities: [old, next] }) => Math.min(old, next)),
    )
    expect(overlap, 'the verses meet faint').toBeLessThan(0.3)
    const startsAt = verses.find(({ opacities: [, next] }) => next > 0.05)?.at
    const fullAt = verses.find(({ opacities: [, next] }) => next >= 0.95)?.at
    expect(
      fullAt! - startsAt!,
      'the new verse fades in slowly',
    ).toBeGreaterThan(250)
    expect(verses.at(-1)?.opacities).toEqual([0, 1])
  })
})
