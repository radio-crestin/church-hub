import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import type {
  AnimationType,
  TextEffectType,
} from '../src/features/presentation/types'

/**
 * The lyric animations that bring a verse in line by line, word by word or
 * letter by letter: each plays with what the GPU draws alone (opacity and
 * transform; the browser itself says it took them), shows the whole verse within about a second and
 * leaves it exactly as a plain slide; the live preview plays the same one as
 * the projector; and a theme gets them from its Design tab.
 */

/** What each effect moves on its own, and what it changes. */
const EFFECTS: Record<TextEffectType, 'line' | 'word' | 'letter'> = {
  'line-by-line': 'line',
  'alternate-sides': 'line',
  'zoom-lines': 'line',
  'stretch-lines': 'line',
  'word-by-word': 'word',
  'focus-words': 'word',
  'light-sweep': 'word',
  'rise-from-line': 'word',
  'pop-words': 'word',
  'bounce-words': 'word',
  'swing-words': 'word',
  'unfold-words': 'word',
  'letter-by-letter': 'letter',
  'focus-letters': 'letter',
  'open-center': 'letter',
  'letter-wave': 'letter',
  'close-spacing': 'letter',
  'falling-letters': 'letter',
  'scattered-letters': 'letter',
}
const TYPES = Object.keys(EFFECTS) as TextEffectType[]
const DURATION = 900
const PREVIEW = '[data-testid="live-preview"]'
/** Drawn by the browser's compositor, off the page's own thread. */
const COMPOSITED = ['opacity', 'transform']
/**
 * Chromium's "it changes nothing on the page": one that only holds a word
 * hidden, or whose piece was just taken away.
 */
const NOTHING_CHANGES = 1 << 17

const stamp = Date.now()
const VERSES = [
  ['Mare ești Tu', 'și vrednic de laudă', 'Cântă, suflete'],
  ['Când văd cerul', 'și stelele Tale', 'mă minunez, Doamne'],
  // One word changes: only that line comes in anew
  ['Când văd cerul', 'și stelele Tale', 'mă închin, Doamne'],
]
const LONG_VERSE = Array.from(
  { length: 12 },
  (_, line) => `Rândul ${line} al unui psalm lung pentru toată adunarea`,
)
const toHtml = (lines: string[]) =>
  lines.map((line) => `<p>${line}</p>`).join('')

async function songWith(request: APIRequestContext, slides: string[][]) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Efecte ${stamp} ${slides.length}`,
      slides: slides.map((lines, sortOrder) => ({
        content: toHtml(lines),
        sortOrder,
      })),
    },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data.id as number
}

/** A projector screen, with a theme of its own. */
async function newScreen(request: APIRequestContext, name: string) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E ${name} ${stamp}`, type: 'primary' },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data.id as number
}

async function songConfig(request: APIRequestContext, screenId: number) {
  const screen = (await (await request.get(`/api/screens/${screenId}`)).json())
    .data
  return screen.contentConfigs.song
}

async function useEffect(
  request: APIRequestContext,
  screenId: number,
  type: TextEffectType,
  duration = DURATION,
  slideIn?: { type: AnimationType; duration: number },
) {
  const config = await songConfig(request, screenId)
  const enter = { type, duration, delay: 0, easing: 'ease-out' }
  config.mainText.animationIn = enter
  config.mainText.slideTransitionIn = { ...enter, ...slideIn }
  for (const kind of ['song', 'song_first_slide', 'song_last_slide']) {
    const saved = await request.put(`/api/screens/${screenId}/config/${kind}`, {
      data: { config },
    })
    expect(saved.ok()).toBe(true)
  }
}

function show(request: APIRequestContext, songId: number, slideIndex: number) {
  return request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex },
  })
}

interface Played {
  /** What moves: how many pieces, and what each frame of each one is */
  frames: string[]
  properties: string[]
  durations: number[]
  /** Pieces drawn apart from the text, over it */
  apart: number
}

/** Notes every animation started within `root`, from now on. */
async function recordAnimations(page: Page, root: string) {
  await page.addInitScript((root) => {
    const seen: {
      target: Element
      frames: ComputedKeyframe[]
      duration: number
    }[] = []
    ;(window as unknown as { __played: typeof seen }).__played = seen
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args)
      const effect = animation.effect as KeyframeEffect
      if (!document.querySelector(root)?.contains(this) && this.isConnected) {
        return animation
      }
      seen.push({
        target: this,
        frames: effect.getKeyframes(),
        duration: Number(effect.getTiming().duration),
      })
      return animation
    }
  }, root)
}

/** The animations played since the last call, in the order they started. */
function played(page: Page): Promise<Played> {
  return page.evaluate(() => {
    const store = window as unknown as {
      __played: {
        target: Element
        frames: ComputedKeyframe[]
        duration: number
      }[]
    }
    const seen = store.__played.splice(0)
    const names = new Set<string>()
    const frames = seen.map(({ frames }) =>
      JSON.stringify(
        frames.map(({ computedOffset, composite, offset, ...rest }) => {
          for (const name of Object.keys(rest)) {
            if (name !== 'easing') names.add(name)
          }
          return { at: Math.round(computedOffset * 1000), ...rest }
        }),
      ),
    )
    return {
      frames,
      properties: [...names].sort(),
      durations: seen.map(({ duration }) => duration),
      apart: seen.filter(({ target }) =>
        target.parentElement?.closest('[data-text-effect]'),
      ).length,
    }
  })
}

/** The same frames, but for what a scaled page rounds differently. */
function expectSameFrames(here: string[], there: string[]) {
  const NUMBER = /-?\d+(\.\d+)?(e-?\d+)?/g
  const shape = (frames: string[]) =>
    frames.map((frame) => frame.replace(NUMBER, '#'))
  const numbers = (frames: string[]) =>
    frames.flatMap((frame) => (frame.match(NUMBER) ?? []).map(Number))
  expect(shape(here)).toEqual(shape(there))
  const expected = numbers(there)
  const off = numbers(here).filter((n, i) => Math.abs(n - expected[i]) > 0.05)
  expect(off).toEqual([])
}

/** Runs `change`; the reasons Chromium gave for not letting the GPU animate it. */
async function leftToTheProcessor(page: Page, change: () => Promise<void>) {
  const browser = page.context().browser() as Browser
  await browser.startTracing(page, {
    categories: ['blink.animations', 'devtools.timeline'],
  })
  await change()
  const trace = JSON.parse((await browser.stopTracing()).toString()) as {
    traceEvents: {
      name: string
      args?: { data?: { compositeFailed?: number } }
    }[]
  }
  const animations = trace.traceEvents.filter(
    ({ name }) => name === 'Animation',
  )
  expect(animations.length).toBeGreaterThan(0)
  return animations
    .map(({ args }) => args?.data?.compositeFailed ?? 0)
    .filter((reason) => reason !== 0 && !(reason & NOTHING_CHANGES))
}

/** Waits until `lines` stand on the screen as a plain slide does. */
async function expectAtRest(page: Page, root: string, lines: string[]) {
  await expect
    .poll(
      () =>
        page.evaluate((root) => {
          const area = document.querySelector(root)
          // Not there yet, or gone while its screen loads: poll stops at an
          // error, so say so and be asked again
          if (!area) return null
          const texts = [
            ...area.querySelectorAll<HTMLElement>('[data-style-anchor]'),
          ].filter((text) => text.textContent)
          const [text] = texts
          const units = [
            ...(text?.querySelectorAll<HTMLElement>(
              '[data-line], [data-token]',
            ) ?? []),
          ]
          const opacityOf = (element: HTMLElement) => {
            let opacity = 1
            for (let el: Element | null = element; el; el = el.parentElement) {
              opacity *= Number(getComputedStyle(el).opacity)
            }
            return opacity
          }
          return {
            text: texts.map(({ innerText }) =>
              innerText.split('\n').filter((line) => line.trim()),
            ),
            moving: area
              .getAnimations({ subtree: true })
              .filter(({ playState }) => playState === 'running').length,
            overlays: area.querySelectorAll('[data-text-effect]').length,
            faded: units.filter((unit) => opacityOf(unit) < 1).length,
            left: units.filter(({ style }) => style.willChange).length,
            box: text?.parentElement?.style.overflow,
          }
        }, root),
      { timeout: 10_000 },
    )
    .toEqual({
      text: [lines],
      moving: 0,
      overlays: 0,
      faded: 0,
      left: 0,
      box: 'hidden',
    })
}

test.describe('Lyric animations', () => {
  let songId: number
  let longSongId: number
  const screens: number[] = []

  test.beforeAll(async ({ request }) => {
    songId = await songWith(request, VERSES)
    longSongId = await songWith(request, [VERSES[0], LONG_VERSE])
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop').catch(() => {})
    for (const id of screens) {
      await request.delete(`/api/screens/${id}`).catch(() => {})
    }
    for (const id of [songId, longSongId]) {
      await request.delete(`/api/songs/${id}`).catch(() => {})
    }
  })

  test('every effect moves its pieces on the GPU and leaves the plain slide', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    const screenId = await newScreen(request, 'Efecte')
    screens.push(screenId)
    await recordAnimations(page, 'body')
    await useEffect(request, screenId, TYPES[0])
    await show(request, songId, 0)
    await page.goto(`/screen/${screenId}`)
    await expectAtRest(page, 'body', VERSES[0])

    const words = VERSES[1].join(' ').split(' ').length
    const letters = VERSES[1].join('').replaceAll(' ', '').length
    const pieces = { line: VERSES[1].length, word: words, letter: letters }
    for (const type of TYPES) {
      await useEffect(request, screenId, type)
      await show(request, songId, 0)
      await expectAtRest(page, 'body', VERSES[0])
      await expect
        .poll(async () => {
          // The screen has the new effect once it plays it
          await played(page)
          return (await songConfig(request, screenId)).mainText
            .slideTransitionIn.type
        })
        .toBe(type)

      const reasons = await leftToTheProcessor(page, async () => {
        await show(request, songId, 1)
        await expectAtRest(page, 'body', VERSES[1])
      })
      expect(reasons, `${type} runs on the GPU alone`).toEqual([])
      const { properties, durations, frames } = await played(page)
      expect(
        properties.filter((name) => !COMPOSITED.includes(name)),
        `${type} moves only what the GPU draws`,
      ).toEqual([])
      expect(
        frames.length,
        `${type} moves ${EFFECTS[type]} by ${EFFECTS[type]}`,
      ).toBeGreaterThanOrEqual(pieces[EFFECTS[type]])
      if (EFFECTS[type] !== 'letter') {
        // Masked words and the light add what draws them; never per letter
        expect(frames.length).toBeLessThan(letters)
      }
      expect(
        Math.max(...durations),
        `${type} shows the whole verse in time`,
      ).toBeLessThanOrEqual(DURATION)
    }
  })

  test('the live preview plays the same effect as the projector', async ({
    page,
    request,
    context,
  }) => {
    const screenId = await newScreen(request, 'Previzualizare')
    screens.push(screenId)
    await useEffect(request, screenId, 'scattered-letters')
    const mirrored = await request.post('/api/screens', {
      data: {
        id: screenId,
        name: `E2E Previzualizare ${stamp}`,
        type: 'primary',
        isPreviewScreen: true,
      },
    })
    expect(mirrored.ok()).toBe(true)
    await show(request, songId, 0)

    const projector = await context.newPage()
    await recordAnimations(projector, 'body')
    await projector.goto(`/screen/${screenId}`)
    await recordAnimations(page, PREVIEW)
    await page.goto('/present')
    await expectAtRest(projector, 'body', VERSES[0])
    await expectAtRest(page, PREVIEW, VERSES[0])
    // One measured in ems, and one from where each letter stands
    for (const [slide, type] of [
      [1, 'scattered-letters'],
      [0, 'close-spacing'],
    ] as const) {
      await useEffect(request, screenId, type)
      await expect
        .poll(
          async () =>
            (await songConfig(request, screenId)).mainText.slideTransitionIn
              .type,
        )
        .toBe(type)
      await page.reload()
      await projector.reload()
      await expectAtRest(projector, 'body', VERSES[1 - slide])
      await expectAtRest(page, PREVIEW, VERSES[1 - slide])
      await played(projector)
      await played(page)

      await show(request, songId, slide)
      await expectAtRest(projector, 'body', VERSES[slide])
      await expectAtRest(page, PREVIEW, VERSES[slide])
      const [there, here] = [await played(projector), await played(page)]
      expect(there.frames.length).toBeGreaterThan(VERSES[slide].length)
      expectSameFrames(here.frames, there.frames)
      expect(here.durations).toEqual(there.durations)
    }
    await projector.close()
  })

  test('a word cut short leaves from what was seen of it', async ({
    page,
    request,
  }) => {
    const screenId = await newScreen(request, 'Întrerupt')
    screens.push(screenId)
    // Slow, so that the next slide comes well before the end
    await useEffect(request, screenId, 'word-by-word', 2000)
    await recordAnimations(page, 'body')
    await show(request, songId, 1)
    await page.goto(`/screen/${screenId}`)
    await expectAtRest(page, 'body', VERSES[1])

    await show(request, songId, 2)
    const word = page.locator('[data-token]', { hasText: 'închin' })
    await expect
      .poll(() => word.evaluate((el) => Number(getComputedStyle(el).opacity)))
      .toBeGreaterThan(0.3)
    await played(page)
    await show(request, songId, 1)
    await expect(word).toHaveCount(0)
    await expectAtRest(page, 'body', VERSES[1])
    const leaving = (await played(page)).frames
      .map((frames) => JSON.parse(frames) as { opacity?: string }[])
      .map((frames) => frames.map(({ opacity }) => Number(opacity)))
      .filter((opacities) => opacities.at(-1) === 0)
    expect(Math.max(...leaving.map(([from]) => from))).toBeGreaterThan(0.3)
  })

  test('a slide that fades in takes the letters of the one before away', async ({
    page,
    request,
  }) => {
    const screenId = await newScreen(request, 'Litere')
    screens.push(screenId)
    // Letters only as the song first appears; its slides then fade. Far too
    // slow to be over by itself when the next slide has come
    await useEffect(request, screenId, 'falling-letters', 30_000, {
      type: 'fade',
      duration: 600,
    })
    // Seen once before, so its font is there: a new font lays the text out anew
    await show(request, songId, 0)
    await page.goto(`/screen/${screenId}`)
    await expect(page.locator('[data-token]').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await request.post('/api/presentation/stop')
    await expect(page.locator('[data-token]')).toHaveCount(0)
    await show(request, songId, 1)
    const overlay = page.locator('[data-text-effect]')
    await expect(overlay).toHaveCount(1)
    await show(request, songId, 2)
    await expect(
      page.locator('[data-token]', { hasText: 'închin' }),
    ).toHaveCount(1)
    expect(await overlay.count()).toBe(0)
    await expectAtRest(page, 'body', VERSES[2])
  })

  test('only what changes comes in, and nothing stays hidden however fast the slides go', async ({
    page,
    request,
  }) => {
    const screenId = await newScreen(request, 'Grabă')
    screens.push(screenId)
    await useEffect(request, screenId, 'falling-letters')
    await recordAnimations(page, 'body')
    await show(request, songId, 1)
    await page.goto(`/screen/${screenId}`)
    await expectAtRest(page, 'body', VERSES[1])
    await played(page)

    // One line has a new word: its letters fall, the other lines stay
    await show(request, songId, 2)
    await expectAtRest(page, 'body', VERSES[2])
    const { apart } = await played(page)
    expect(apart).toBe(VERSES[2][2].replaceAll(' ', '').length)

    // The next slide before this one is in, over and over
    for (let press = 0; press < 8; press++) {
      await show(request, songId, press % 2)
      await page.waitForTimeout(120)
    }
    await show(request, songId, 0)
    await expectAtRest(page, 'body', VERSES[0])
  })

  test('a long text comes in by words, not hundreds of letters', async ({
    page,
    request,
  }) => {
    const screenId = await newScreen(request, 'Lung')
    screens.push(screenId)
    await useEffect(request, screenId, 'letter-wave')
    await recordAnimations(page, 'body')
    await show(request, longSongId, 0)
    await page.goto(`/screen/${screenId}`)
    await expectAtRest(page, 'body', VERSES[0])
    await played(page)

    await show(request, longSongId, 1)
    await expectAtRest(page, 'body', LONG_VERSE)
    const { apart, frames, durations } = await played(page)
    expect(apart).toBe(0)
    expect(frames.length).toBeGreaterThanOrEqual(LONG_VERSE.length)
    expect(frames.length).toBeLessThan(200)
    expect(Math.max(...durations)).toBeLessThanOrEqual(DURATION)
  })

  test('a theme gets an animation from its Design tab, and goes back to the fade', async ({
    page,
    request,
  }) => {
    const themes = (await (await request.get('/api/slide-templates')).json())
      .data as { id: number; bundledKey: string | null }[]
    const theme = themes.find(
      ({ bundledKey }) => bundledKey === 'photo_calm_sea',
    )
    const schedule = await request.post('/api/schedules', {
      data: { title: `E2E Efecte ${stamp}` },
    })
    const scheduleId = (await schedule.json()).data.id as number
    try {
      const chosen = await request.put(
        `/api/schedules/${scheduleId}/template`,
        {
          data: { templateId: theme?.id },
        },
      )
      expect(chosen.ok()).toBe(true)
      const ownId = (
        await (await request.get(`/api/schedules/${scheduleId}`)).json()
      ).data.templateId as number
      const layouts = async () => {
        const { data } = await (
          await request.get(`/api/slide-templates/${ownId}`)
        ).json()
        return data.layouts
      }
      const songLook = async () => (await layouts()).song
      const before = await layouts()

      await page.goto(`/schedules/${scheduleId}`)
      await page.getByTestId('schedule-edit-theme').click()
      await page.getByTestId('screen-editor-tab-design').click()
      const choose = async (name: RegExp) => {
        await page.getByTestId('theme-design-transition').click()
        await page.getByRole('option', { name }).click()
        // The picture shows it at once
        await expect(
          page.getByTestId('theme-design-transition-preview'),
        ).toBeVisible()
        await page.getByTestId('screen-editor-save').click()
      }
      await choose(/^(Word by word|Cuvânt cu cuvânt)$/)
      await expect
        .poll(async () => {
          const { mainText } = await songLook()
          return [mainText.animationIn.type, mainText.slideTransitionIn.type]
        })
        .toEqual(['word-by-word', 'word-by-word'])
      // The old slide still leaves with a fade, and the reference fades
      const { mainText } = await songLook()
      expect(mainText.slideTransitionOut.type).toBe('fade')
      const { referenceText } = (await layouts()).bible
      expect(referenceText.slideTransitionIn.type).toBe('fade')

      // Its duration is the words' alone
      await page
        .getByTestId('theme-design-panel')
        .locator('input[type="range"]')
        .last()
        .fill('1200')
      await page.getByTestId('screen-editor-save').click()
      await expect
        .poll(
          async () => (await songLook()).mainText.slideTransitionIn.duration,
        )
        .toBe(1200)
      expect((await layouts()).bible.referenceText).toEqual(referenceText)

      // Back to the fade, the theme is as it was, its own timing included
      await choose(/^(Fade|Estompare)$/)
      await expect.poll(layouts).toEqual(before)
    } finally {
      await request.delete(`/api/schedules/${scheduleId}`)
    }
  })
})
