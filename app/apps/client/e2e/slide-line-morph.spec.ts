import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * A slide change animates only the lines that changed: when the next slide
 * keeps some lines of the one on screen (a chorus repeated with one line
 * changed), every kept line stays perfectly still on the same DOM node while
 * a changed line, even one sharing most of its words, fades out and in as a
 * whole line, with the slide's transition. A slide that keeps no line
 * ("… slide 1" → "… slide 2") crossfades as a whole. A Bible reference
 * swaps its verse number at once (bible-reference-instant.spec.ts).
 */

const stamp = Date.now()
const CHORUS = [
  `Mărire Ție, Doamne ${stamp}`,
  'Cântăm cu bucurie',
  'Tu ne-ai dat viață',
  'Și har fără sfârșit',
]
const OTHER_VERSE = [
  'Pe ape liniștite',
  'Mă duce Păstorul',
  'Sufletul mi-l înviorează',
  'Pe cărări drepte',
]
const CHORUS_SLIDES = [
  CHORUS,
  [CHORUS[0], 'Cântăm cu credință', CHORUS[2], CHORUS[3]],
  OTHER_VERSE,
]

const toHtml = (lines: string[]) =>
  lines.map((line) => `<p>${line}</p>`).join('')

interface KeptWord {
  text: string
  /** Still the node it had before the change, in the slide's text */
  same: boolean
  /** Its opacity times its ancestors' */
  opacity: number
  /** Opacity animations running on it or on its line */
  fades: number
  /** Other animations on it or its line: a glide to a new place */
  glides: number
}

interface Frame {
  /** Every word on screen before the change except the one that changes */
  kept: KeptWord[]
  /** How opaque the word coming in looks (0 when not on the page) */
  incoming: number
  /** How opaque the word going away looks, wherever it is drawn */
  outgoing: number
  /** An opacity animation is running on the incoming word or around it */
  incomingFades: boolean
  /** An opacity animation is running on the outgoing word or around it */
  outgoingFades: boolean
  /** The words drawn fading out on their own over the new slide */
  leavingWords: string[]
  /** A whole slide fading out under the new one */
  slideCrossfade: boolean
  /** Frames drawn since sampling began */
  drawn: number
}

interface SlideChange {
  /** Where the slide is drawn: the projector screen or the Control Room preview */
  root: string
  incoming: string
  outgoing: string
  /** Kept words the change may move to a new place (they glide there) */
  mayGlide?: string[]
  /**
   * The line `outgoing` is on, when the whole line changes: its other words
   * aren't kept either, they leave with it.
   */
  changedLine?: string
}

/**
 * Marks every word of the slide on screen except `outgoing`, then samples
 * every frame and DOM change from before `action` until the incoming word is fully shown and
 * the outgoing one gone for 20 frames (or 10 s).
 */
async function sampleSlideChange(
  page: Page,
  change: SlideChange,
  action: () => Promise<unknown>,
): Promise<Frame[]> {
  await page.evaluate(
    ({ root, incoming, outgoing, changedLine }) =>
      new Promise<void>((started) => {
        type Marked = HTMLElement & { __kept?: boolean }
        const inRoot = (selector: string) => [
          ...document.querySelectorAll<Marked>(`${root} ${selector}`),
        ]
        // The slide's own text: not a slide fading out under it
        const currentText = () =>
          inRoot('[data-style-anchor]').find(
            (anchor) => !anchor.closest('[data-leaving]'),
          )
        const wordsIn = (element: Element | undefined) => [
          ...(element?.querySelectorAll<Marked>('[data-token]') ?? []),
        ]
        const isShown = (element: HTMLElement) =>
          getComputedStyle(element).visibility !== 'hidden'
        const opacityOf = (element: HTMLElement | undefined) => {
          let opacity = element ? 1 : 0
          for (let el = element ?? null; el; el = el.parentElement) {
            opacity *= Number(getComputedStyle(el).opacity)
          }
          return opacity
        }
        const isOpacityAnimation = (animation: Animation) =>
          (animation.effect as KeyframeEffect)
            .getKeyframes()
            .some((keyframe) => 'opacity' in keyframe)
        // Seen even between two sparse frames: a slow machine may draw no
        // frame in the middle of a 300 ms fade.
        const isAnimatingOpacity = (element: HTMLElement | undefined) => {
          for (let el = element ?? null; el; el = el.parentElement) {
            if (
              el
                .getAnimations()
                .some(
                  (animation) =>
                    animation.playState === 'running' &&
                    isOpacityAnimation(animation),
                )
            )
              return true
          }
          return false
        }
        const outgoingWords = () =>
          inRoot('[data-token]').filter(
            (word) => word.textContent === outgoing && isShown(word),
          )

        const onChangedLine = (word: HTMLElement) =>
          !!changedLine &&
          word.closest('[data-line]')?.textContent?.trim() === changedLine
        const marked = wordsIn(currentText()).filter(
          (word) =>
            word.textContent?.trim() &&
            word.textContent !== outgoing &&
            !onChangedLine(word),
        )
        for (const word of marked) word.__kept = true

        const frames: Frame[] = []
        let settledFrames = 0
        let drawn = 0
        const end = performance.now() + 10_000
        ;(window as unknown as { __frames: Promise<Frame[]> }).__frames =
          new Promise((resolve) => {
            const record = () => {
              const text = currentText()
              const incomingWord = wordsIn(text).find(
                (word) => word.textContent === incoming,
              )
              const frame: Frame = {
                kept: marked.map((word) => {
                  const animations = [
                    ...word.getAnimations(),
                    ...(word
                      .closest<HTMLElement>('[data-line]')
                      ?.getAnimations() ?? []),
                  ]
                  const fades = animations.filter(isOpacityAnimation).length
                  return {
                    text: word.textContent ?? '',
                    same: word.__kept === true && !!text?.contains(word),
                    opacity: opacityOf(word),
                    fades,
                    glides: animations.length - fades,
                  }
                }),
                incoming: opacityOf(incomingWord),
                outgoing: Math.max(0, ...outgoingWords().map(opacityOf)),
                incomingFades: isAnimatingOpacity(incomingWord),
                outgoingFades: outgoingWords().some(isAnimatingOpacity),
                leavingWords: inRoot('[data-leaving-lines] [data-token]')
                  .filter((word) => word.textContent?.trim() && isShown(word))
                  .map((word) => word.textContent ?? ''),
                // Empty elements (the gamă, "Amin") crossfade nothing.
                slideCrossfade: inRoot('[data-leaving]').some((layer) =>
                  layer.textContent?.trim(),
                ),
                drawn,
              }
              frames.push(frame)
              return frame
            }
            // Also right after each DOM change: a slow machine may draw no
            // frame while a 300 ms fade runs, but the change's animations
            // exist from the moment it commits.
            const changes = new MutationObserver(() => record())
            changes.observe(document.body, {
              subtree: true,
              childList: true,
              attributes: true,
              characterData: true,
            })
            const sample = () => {
              drawn++
              const frame = record()
              const atRest = frame.incoming === 1 && frame.outgoing === 0
              settledFrames = atRest ? settledFrames + 1 : 0
              if (settledFrames >= 20 || performance.now() > end) {
                changes.disconnect()
                resolve(frames)
              } else requestAnimationFrame(sample)
            }
            sample()
            started()
          })
      }),
    change,
  )
  await action()
  return page.evaluate(
    () => (window as unknown as { __frames: Promise<Frame[]> }).__frames,
  )
}

const isFading = (opacity: number) => opacity > 0.05 && opacity < 0.95
const incomingFades = (frame: Frame) =>
  frame.incomingFades || isFading(frame.incoming)
const outgoingFades = (frame: Frame) =>
  frame.outgoingFades || isFading(frame.outgoing)

/**
 * Waits until the slide's text is fully shown and nothing animates: its
 * entrance fade has ended, so its last frames (opacity 0.99999…) don't read
 * as a kept word fading. A slow first paint delays when that fade starts.
 */
async function waitForStillScreen(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const texts = [
          ...document.querySelectorAll<HTMLElement>('[data-style-anchor]'),
        ]
        const shown = (text: HTMLElement) => {
          for (let el: HTMLElement | null = text; el; el = el.parentElement) {
            if (getComputedStyle(el).opacity !== '1') return false
          }
          return true
        }
        return (
          texts.length > 0 &&
          texts.every(shown) &&
          document.getAnimations().length === 0
        )
      }),
    )
    .toBe(true)
}

function nextSlide(request: APIRequestContext) {
  return request.post('/api/presentation/navigate-temporary', {
    data: { direction: 'next', requestTimestamp: Date.now() },
  })
}

/**
 * On every frame of the change, every other word keeps its node, fully shown,
 * never fading (and never moving, unless listed in `mayGlide`), and nothing but
 * `outgoing` (or its whole `changedLine`) fades out; it fades out where it was
 * while `incoming` fades in.
 */
async function expectOnlyTheChangeAnimates(
  page: Page,
  request: APIRequestContext,
  change: SlideChange,
) {
  const frames = await sampleSlideChange(page, change, async () =>
    expect((await nextSlide(request)).ok()).toBeTruthy(),
  )
  const leaving = change.changedLine?.split(' ') ?? [change.outgoing]

  expect(frames[0].kept.length, 'the kept words were found').toBeGreaterThan(2)
  for (const frame of frames) {
    for (const { text, same, opacity, fades, glides } of frame.kept) {
      expect({ text, same, opacity, fades }).toEqual({
        text,
        same: true,
        opacity: 1,
        fades: 0,
      })
      if (!change.mayGlide?.includes(text))
        expect({ text, glides }).toEqual({ text, glides: 0 })
    }
    for (const word of frame.leavingWords) expect(leaving).toContain(word)
  }
  expect(
    frames.some((frame) =>
      leaving.every((word) => frame.leavingWords.includes(word)),
    ),
    `"${leaving.join(' ')}" leaves as a whole`,
  ).toBe(true)
  expect(
    frames.some((frame) => frame.slideCrossfade),
    'the whole slide never crossfades',
  ).toBe(false)
  expect(frames.some(outgoingFades), `"${change.outgoing}" fades out`).toBe(
    true,
  )
  expect(frames.some(incomingFades), `"${change.incoming}" fades in`).toBe(true)
  expect(frames.at(-1)).toMatchObject({ incoming: 1, outgoing: 0 })
  await expect(page.locator(`${change.root} [data-leaving-lines]`)).toHaveCount(
    0,
  )
}

/**
 * The whole slide crossfades: the old one fades out as a whole, no word leaves
 * on its own, and the new one starts fading in while the old one fades out.
 */
async function expectWholeSlideCrossfade(
  page: Page,
  request: APIRequestContext,
  change: SlideChange,
) {
  const crossfade = await sampleSlideChange(page, change, async () =>
    expect((await nextSlide(request)).ok()).toBeTruthy(),
  )
  expect(
    crossfade.some((frame) => frame.slideCrossfade),
    'the old slide fades out as a whole',
  ).toBe(true)
  expect(
    crossfade.every((frame) => frame.leavingWords.length === 0),
    'no word leaves on its own',
  ).toBe(true)
  // The new slide starts fading in while the old one fades out, not after
  // it: mounted, then faded in two frames later (useSlideAnimation), plus
  // a render. Counted in frames, as a GPU-less WebKit draws one in 250 ms.
  const fadeOutStart = crossfade.find(outgoingFades)?.drawn ?? Infinity
  const fadeInStart = crossfade.find(incomingFades)?.drawn ?? Infinity
  expect(
    fadeInStart - fadeOutStart,
    'frames from the old slide fading out to the new one fading in',
  ).toBeLessThanOrEqual(4)
  expect(crossfade.at(-1)).toMatchObject({ incoming: 1, outgoing: 0 })
}

async function createSong(request: APIRequestContext, slides: string[][]) {
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E Line morph song ${stamp} ${slides.length}`,
      slides: slides.map((lines, sortOrder) => ({
        content: toHtml(lines),
        sortOrder,
      })),
    },
  })
  expect(song.ok()).toBeTruthy()
  return (await song.json()).data.id as number
}

test.describe('Slide changes animate only the lines that changed', () => {
  let screenId: number | undefined
  let chorusSongId: number | undefined

  test.beforeAll(async ({ request }) => {
    const screen = await request.post('/api/screens', {
      data: { name: `E2E Line morph ${stamp}`, type: 'primary' },
    })
    expect(screen.ok()).toBeTruthy()
    screenId = (await screen.json()).data.id as number
    chorusSongId = await createSong(request, CHORUS_SLIDES)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop').catch(() => {})
    if (screenId) await request.delete(`/api/screens/${screenId}`)
    if (chorusSongId) await request.delete(`/api/songs/${chorusSongId}`)
  })

  test('a chorus with one line changed keeps the other lines still and fades that line whole; a slide sharing nothing crossfades', async ({
    page,
    request,
  }) => {
    await request.post('/api/presentation/temporary-song', {
      data: { songId: chorusSongId, slideIndex: 0 },
    })
    await page.goto(`/screen/${screenId}`)
    await expect(page.locator('[data-style-anchor]')).toContainText(CHORUS[1])
    await waitForStillScreen(page)

    await expectOnlyTheChangeAnimates(page, request, {
      root: '',
      incoming: 'credință',
      outgoing: 'bucurie',
      changedLine: CHORUS[1],
    })

    // A slide that shares no line: the whole slide crossfades, as before.
    await waitForStillScreen(page)
    await expectWholeSlideCrossfade(page, request, {
      root: '',
      incoming: 'Păstorul',
      outgoing: 'Mărire',
    })
  })

  test('the Control Room preview fades the changed line whole too', async ({
    page,
    request,
  }) => {
    const root = '[data-testid="live-preview"]'
    await request.post('/api/presentation/temporary-song', {
      data: { songId: chorusSongId, slideIndex: 0 },
    })
    await page.goto('/present')
    await expect(page.locator(`${root} [data-style-anchor]`)).toContainText(
      CHORUS[1],
      { timeout: 15_000 },
    )
    await waitForStillScreen(page)

    await expectOnlyTheChangeAnimates(page, request, {
      root,
      incoming: 'credință',
      outgoing: 'bucurie',
      changedLine: CHORUS[1],
    })
  })
})
