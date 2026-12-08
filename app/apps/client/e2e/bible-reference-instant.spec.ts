import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Going on to the next verse, the Bible reference swaps its text at once
 * ("Ioan 3:16" → "Ioan 3:17"): it never fades and no copy of it fades out,
 * on the projector, a stage screen and the Control Room preview. The verse
 * itself still changes with the slide's transition, and the reference still
 * fades in when the verse first comes on.
 */

const stamp = Date.now()

interface Verse {
  id: number
  translationId: number
  bookId: number
  bookName: string
  bookCode: string
  chapter: number
  verse: number
  text: string
}

interface ReferenceFrame {
  /** The references drawn as the current text (not a copy fading out) */
  shown: string[]
  /** How opaque the least opaque part of the shown reference looks */
  opacity: number
  /** An opacity animation runs on the shown reference or around it */
  fades: boolean
  /** A copy of the reference, or of a part of it, is drawn fading out */
  exits: boolean
  /** The old verse is drawn fading out under the new one */
  verseLeaves: boolean
}

/** A reference line: "<book> 3:16", whatever the book is called in the UI. */
const REFERENCE_LINE = '\\s3:1[67]$'

async function findVerse(request: APIRequestContext, query: string) {
  const search = await request.get(
    `/api/bible/search?q=${encodeURIComponent(query)}`,
  )
  expect(search.ok()).toBeTruthy()
  const verse = (await search.json()).data.results[0] as Verse | undefined
  expect(verse, `${query} is in the test Bible`).toBeTruthy()
  return verse as Verse
}

async function presentVerse(request: APIRequestContext, verse: Verse) {
  const response = await request.post('/api/presentation/temporary-bible', {
    data: {
      verseId: verse.id,
      reference: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
      text: verse.text,
      translationAbbreviation: 'VDC',
      bookName: verse.bookName,
      translationId: verse.translationId,
      bookId: verse.bookId,
      bookCode: verse.bookCode,
      chapter: verse.chapter,
      currentVerseIndex: verse.verse - 1,
    },
  })
  expect(response.ok()).toBeTruthy()
}

/** The operator's Next: the server moves on to the chapter's next verse. */
async function nextVerse(request: APIRequestContext) {
  const response = await request.post('/api/presentation/navigate-temporary', {
    data: { direction: 'next', requestTimestamp: Date.now() },
  })
  expect(response.ok()).toBeTruthy()
}

/**
 * Samples the reference on every frame and DOM change from just before
 * `action` until it shows `settled`, fully opaque and still, for 20 frames
 * (or 10 s).
 */
async function sampleReference(
  page: Page,
  options: { root: string; settled: string; oldVerse: string },
  action: () => Promise<unknown>,
): Promise<ReferenceFrame[]> {
  await page.evaluate(
    ({ root, settled, oldVerse, referenceLine }) =>
      new Promise<void>((started) => {
        const isReference = new RegExp(referenceLine)
        const inRoot = (selector: string) => [
          ...document.querySelectorAll<HTMLElement>(`${root} ${selector}`),
        ]
        const leavingSelector = '[data-leaving], [data-leaving-lines]'
        const referenceLines = () =>
          inRoot('[data-line]').filter(
            (line) =>
              isReference.test(line.textContent?.trim() ?? '') &&
              !line.closest(leavingSelector),
          )
        const opacityOf = (element: HTMLElement) => {
          let opacity = 1
          for (
            let el: HTMLElement | null = element;
            el;
            el = el.parentElement
          ) {
            opacity *= Number(getComputedStyle(el).opacity)
          }
          return opacity
        }
        const isOpacityAnimation = (animation: Animation) =>
          animation.playState === 'running' &&
          (animation.effect as KeyframeEffect)
            .getKeyframes()
            .some((keyframe) => 'opacity' in keyframe)
        // On the line, on one of its words, or on what holds the line
        const animatesOpacity = (line: HTMLElement) =>
          document.getAnimations().some((animation) => {
            const target = (animation.effect as KeyframeEffect).target
            return (
              target instanceof Node &&
              (target.contains(line) || line.contains(target)) &&
              isOpacityAnimation(animation)
            )
          })

        const frames: ReferenceFrame[] = []
        let settledFrames = 0
        const end = performance.now() + 10_000
        const record = () => {
          const lines = referenceLines()
          const parts = lines.flatMap((line) => [
            line,
            ...line.querySelectorAll<HTMLElement>('[data-token]'),
          ])
          const frame: ReferenceFrame = {
            shown: lines.map((line) => line.textContent?.trim() ?? ''),
            opacity: parts.length ? Math.min(...parts.map(opacityOf)) : 0,
            fades: lines.some(animatesOpacity),
            exits: inRoot(leavingSelector).some((element) =>
              /3:1[67]|^\s*1[67]\s*$/m.test(element.textContent ?? ''),
            ),
            verseLeaves: inRoot('[data-leaving]').some((element) =>
              element.textContent?.includes(oldVerse),
            ),
          }
          frames.push(frame)
          return frame
        }
        ;(
          window as unknown as { __frames: Promise<ReferenceFrame[]> }
        ).__frames = new Promise((resolve) => {
          // Also right after each DOM change: a slow machine may draw no
          // frame while a fade runs, but its animations exist from the
          // moment the change commits.
          const changes = new MutationObserver(() => record())
          changes.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          })
          const sample = () => {
            const frame = record()
            const atRest =
              frame.shown.length === 1 &&
              frame.shown[0].endsWith(settled) &&
              frame.opacity === 1 &&
              !frame.fades &&
              !frame.exits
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
    { ...options, referenceLine: REFERENCE_LINE },
  )
  await action()
  return page.evaluate(
    () =>
      (window as unknown as { __frames: Promise<ReferenceFrame[]> }).__frames,
  )
}

interface Display {
  name: string
  /** The page the display is on, given the test screens */
  path: (screens: { primary: number; stage: number }) => string
  /** Where the slide is drawn on that page */
  root: string
  /** The display's text transitions are fades (a stage screen cuts) */
  fades: boolean
}

const DISPLAYS: Display[] = [
  {
    name: 'the projector',
    path: ({ primary }) => `/screen/${primary}`,
    root: '',
    fades: true,
  },
  {
    name: 'a stage screen',
    path: ({ stage }) => `/screen/${stage}`,
    root: '',
    fades: false,
  },
  {
    name: 'the Control Room preview',
    path: () => '/present',
    root: '[data-testid="live-preview"]',
    fades: true,
  },
]

test.describe('The Bible reference changes at once from verse to verse', () => {
  const screens = { primary: 0, stage: 0 }
  let first: Verse
  let second: Verse

  test.beforeAll(async ({ request }) => {
    for (const type of ['primary', 'stage'] as const) {
      const screen = await request.post('/api/screens', {
        data: { name: `E2E Reference ${type} ${stamp}`, type },
      })
      expect(screen.ok()).toBeTruthy()
      screens[type] = (await screen.json()).data.id as number
    }
    first = await findVerse(request, 'Ioan 3:16')
    second = await findVerse(request, 'Ioan 3:17')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop').catch(() => {})
    for (const id of Object.values(screens)) {
      if (id) await request.delete(`/api/screens/${id}`)
    }
  })

  for (const display of DISPLAYS) {
    test(`on ${display.name}`, async ({ page, request }) => {
      await request.post('/api/presentation/stop')
      // The verse is shown once the page listens, so it sees it come on
      // (the server greets a socket as soon as it has registered it).
      const greeted = new Promise<void>((resolve) =>
        page.on('websocket', (ws) => {
          if (ws.url().endsWith('/ws'))
            ws.once('framereceived', () => resolve())
        }),
      )
      await page.goto(display.path(screens))
      await greeted
      if (display.root) {
        await expect(page.locator(display.root)).toBeVisible({
          timeout: 15_000,
        })
      }
      const oldVerse = first.text.slice(0, 30)

      // The verse comes on: the reference fades in with it, as before.
      const entrance = await sampleReference(
        page,
        { root: display.root, settled: '3:16', oldVerse },
        () => presentVerse(request, first),
      )
      expect(entrance.at(-1)?.shown).toEqual([expect.stringMatching(/3:16$/)])
      if (display.fades) {
        expect(
          entrance.some((frame) => frame.fades || frame.opacity < 0.95),
          'the reference fades in when the verse first comes on',
        ).toBe(true)
      }

      // Next: "3:16" becomes "3:17" in a single swap.
      const change = await sampleReference(
        page,
        { root: display.root, settled: '3:17', oldVerse },
        () => nextVerse(request),
      )
      for (const frame of change) {
        expect(frame.shown, 'one reference, the old or the new').toEqual([
          expect.stringMatching(/3:1[67]$/),
        ])
        expect(
          { opacity: frame.opacity, fades: frame.fades, exits: frame.exits },
          `"${frame.shown[0]}" is drawn fully, with no fade`,
        ).toEqual({ opacity: 1, fades: false, exits: false })
      }
      expect(change.at(-1)?.shown).toEqual([expect.stringMatching(/3:17$/)])
      if (display.fades) {
        expect(
          change.some((frame) => frame.verseLeaves),
          'the verse itself still changes with the slide transition',
        ).toBe(true)
      }
      await expect(
        page
          .locator(display.root || 'body')
          .getByText(second.text.slice(0, 30)),
      ).not.toHaveCount(0)
    })
  }
})
