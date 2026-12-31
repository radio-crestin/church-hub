import { writeFile } from 'node:fs/promises'
import {
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
  type WebSocketRoute,
} from '@playwright/test'

import { comparePictures, type Picture } from './helpers/compare-pictures'

/**
 * The preview is the projection's own picture, only smaller. The main screen
 * and the Control Room are open side by side, both drawing the same live
 * slide, and their pictures, taken at the same moment and brought to one
 * size, must match: text size, line breaks, positions, colours, background,
 * clock, key, song title, marked words and the next slide's strip. Checked on the projector sizes
 * churches have, one with other proportions than the screen's design and one
 * as Windows gives it at 125% scaling included. The screen's settings and the
 * presentation state are rewritten in the browser only, so nothing here
 * changes the real screens or what is live.
 */

/**
 * The share of pixels that may differ: two drawings of one slide at other
 * sizes leave 0 to 0.03%, a text a little larger or another clock is over 1%.
 */
const MAX_DIFFERING = 0.002

/** A quarter past seven, on every page: a clock never ticks between pictures. */
const NOW = new Date('2026-12-24T19:15:30')

const VERSES = [
  'Căci atât de mult a iubit Dumnezeu lumea, încât L-a dat pe singurul Lui Fiu, pentru ca oricine crede în El să nu piară, ci să aibă viața veșnică.',
  'Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume ca să judece lumea, ci ca lumea să fie mântuită prin El.',
]
const LONG_SLIDES = [
  [
    'Îți mulțumim, Îți mulțumim, Părinte veșnic și divin,',
    'Căci Tu ne dai, iar noi primim din harul Tău deplin,',
    'Și-n fiecare dimineață nouă văd bunătatea Ta,',
    'O, cât de mare-i dragostea ce ne-ai arătat pe Golgota,',
    'De-aceea cântăm cu toții astăzi, cu inimile pline de har,',
    'Căci Tu prin harul minunat mereu ne-ai binecuvântat.',
  ],
  ['Slavă Ție, Doamne sfânt,', 'Pe pământ și-n cer cântând.'],
  ['Amin, amin, slavă Ție!'],
]

/** Pictures twice as sharp: a letter snapped to a pixel moves half as much. */
const PIXEL_RATIO = 2
test.use({ deviceScaleFactor: PIXEL_RATIO })

const SONG_TITLE = 'E2E Picture Song'
const PLAIN_SONG = 1
const CHORDED_SONG = 2
const CHORDS = [0, 2, 4, 7, 10, 13, 17, 21].map((wordIndex, index) => ({
  wordIndex,
  chord: ['G', 'D/F#', 'Em7', 'C'][index % 4],
}))

/** A background whose every part looks different, so none may move. */
const PICTURE_BACKGROUND = {
  type: 'image',
  imageUrl: `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#7a1f1f"/><stop offset="1" stop-color="#123a7a"/></linearGradient></defs><rect width="1200" height="900" fill="url(#g)"/><circle cx="900" cy="300" r="180" fill="#1f7a4d"/></svg>',
  )}`,
  opacity: 1,
}

function song(currentSlideIndex: number, chorded = false) {
  return {
    type: 'song',
    data: {
      songId: chorded ? CHORDED_SONG : PLAIN_SONG,
      title: SONG_TITLE,
      keyLine: 'Sol major',
      slides: LONG_SLIDES.map((lines, index) => ({
        id: index + 1,
        sortOrder: index,
        content: lines.map((line) => `<p>${line}</p>`).join(''),
        chords: chorded ? CHORDS : null,
      })),
      currentSlideIndex,
      background: currentSlideIndex === 1 ? PICTURE_BACKGROUND : null,
    },
  }
}

/** What goes on the main screen, one after the other. */
const SLIDES = [
  { name: 'long-song', content: song(0) },
  { name: 'long-song-with-chords', content: song(0, true) },
  { name: 'short-song-on-a-picture', content: song(1) },
  { name: 'last-slide', content: song(2) },
  {
    name: 'bible-verse',
    content: {
      type: 'bible',
      data: {
        verseId: 16,
        // As the Bible translation names it, whatever the app's language
        reference: 'Ioan 3:16',
        text: VERSES[0],
        translationAbbreviation: 'VDC',
        bookName: 'Ioan',
        translationId: 1,
        bookId: 43,
        bookCode: 'JHN',
        chapter: 3,
        currentVerseIndex: 15,
      },
    },
  },
  {
    name: 'announcement',
    content: {
      type: 'announcement',
      data: {
        content:
          '<p>Joi, de la ora 18:00, ne întâlnim la repetiția corului mare.</p><p>Aduceți mapele!</p>',
      },
    },
  },
  { name: 'only-the-clock', content: null },
]

/** What the operator marked on the verse. */
const MARKS = [
  { id: 'mark-1', start: 5, end: 17, highlight: '#FFFF00' },
  {
    id: 'mark-2',
    start: 20,
    end: 42,
    underline: true,
    underlineColor: '#FF3B30',
  },
]

interface Box {
  width: number
  height: number
}

/** The projector windows' sizes, in the pixels their page is laid out in. */
const PROJECTORS: {
  name: string
  size: Box
  slides: typeof SLIDES
  /** With the song's title turned on, in a box over the lyrics' own. */
  titled?: boolean
}[] = [
  { name: 'full-hd', size: { width: 1920, height: 1080 }, slides: SLIDES },
  {
    name: 'windows-at-125',
    size: { width: 1536, height: 864 },
    slides: SLIDES.slice(1, 4),
  },
  {
    name: 'wxga-16-10',
    size: { width: 1280, height: 800 },
    slides: SLIDES.slice(1, 4),
  },
  {
    name: 'full-hd, song title on',
    size: { width: 1920, height: 1080 },
    slides: SLIDES.slice(0, 4),
    titled: true,
  },
]

/**
 * No message of the app's own (songs a spec before this one added): it pops
 * up in the page's corner, over the preview's.
 */
const keepMessagesAway = (context: BrowserContext) =>
  context.route('**/api/notifications', (route) =>
    route.fulfill({ json: { data: [] } }),
  )

/** Serves the screen with its clock, key, chords and next slide all on. */
async function serveScreen(context: BrowserContext, titled = false) {
  await context.route(/\/api\/screens\/\d+$/, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    const screen = body.data
    screen.showChords = true
    if (screen.nextSlideConfig) screen.nextSlideConfig.enabled = true
    for (const config of Object.values(
      screen.contentConfigs as Record<string, { clockEnabled?: boolean }>,
    )) {
      config.clockEnabled = true
    }
    if (titled) {
      const { songTitle } = screen.contentConfigs.song
      const edge = (value: number) => ({ enabled: true, value, unit: '%' })
      songTitle.hidden = false
      songTitle.constraints = {
        top: edge(72),
        right: edge(6),
        bottom: edge(20),
        left: edge(6),
      }
    }
    await route.fulfill({ response, json: body })
  })
}

/**
 * Serves `content()` as the live presentation, over HTTP and on the sockets;
 * the returned function pushes it to every page open, as a slide change is.
 */
async function servePresentation(
  context: BrowserContext,
  content: () => { type: string } | null,
) {
  let version = Date.now() + 10 ** 10
  let live: Record<string, unknown> = {}
  const state = () => ({
    ...live,
    currentSongSlideId: null,
    lastSongSlideId: null,
    isPresenting: content() !== null,
    isHidden: content() === null,
    slideHighlights: content()?.type === 'bible' ? MARKS : [],
    temporaryContent: content(),
    updatedAt: version,
  })
  await context.route('**/api/presentation/**', async (route) => {
    if (route.request().method() !== 'GET') return route.abort()
    if (!route.request().url().endsWith('/presentation/state')) {
      return route.continue()
    }
    const response = await route.fetch()
    const body = await response.json()
    live = body.data
    await route.fulfill({ response, json: { ...body, data: state() } })
  })
  // The operator picked no chords of their own: the song's, as on the screen
  await context.route('**/api/songs/*/chord-versions', (route) => {
    const chords = route.request().url().includes(`/${CHORDED_SONG}/`)
      ? CHORDS
      : null
    return route.fulfill({
      json: {
        data: {
          versions: [],
          chordVersionId: null,
          defaultChordsBySlideId: { 1: chords, 2: chords, 3: chords },
        },
      },
    })
  })
  await context.route('**/api/bible/next-verse/*', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 17,
          bookName: 'Ioan',
          chapter: 3,
          verse: 17,
          text: VERSES[1],
        },
      },
    }),
  )
  const sockets = new Set<WebSocketRoute>()
  await context.routeWebSocket(/\/ws$/, (ws) => {
    sockets.add(ws)
    const server = ws.connectToServer()
    server.onMessage((message) => {
      const data = JSON.parse(message.toString())
      if (data.type === 'presentation_state') {
        live = data.payload
        data.payload = state()
      }
      ws.send(JSON.stringify(data))
    })
  })
  return () => {
    version++
    for (const ws of sockets) {
      ws.send(JSON.stringify({ type: 'presentation_state', payload: state() }))
    }
  }
}

/** A box of the page, in its picture's pixels. */
const inPicture = ({ x, y, width, height }: Picture['area']) => ({
  x: x * PIXEL_RATIO,
  y: y * PIXEL_RATIO,
  width: width * PIXEL_RATIO,
  height: height * PIXEL_RATIO,
})

/**
 * How far the song's words end above its title, in % of the picture's height:
 * negative when they cover it, null when the title or the words are missing.
 */
function roomAboveTitle(picture: Locator) {
  return picture.evaluate((root, title) => {
    const lines = [
      ...root.querySelectorAll('[data-line], [data-testid="chorded-text"]'),
    ].filter((line) => getComputedStyle(line).visibility !== 'hidden')
    const isTitle = (line: Element) => line.textContent?.trim() === title
    const titleLine = lines.find(isTitle)
    const words = lines.filter(
      (line) =>
        !isTitle(line) && /Căci Tu|Pe pământ|Amin/.test(line.textContent ?? ''),
    )
    if (!titleLine || words.length === 0) return null
    const wordsEnd = Math.max(
      ...words.map((line) => line.getBoundingClientRect().bottom),
    )
    const room = titleLine.getBoundingClientRect().top - wordsEnd
    return (room / root.getBoundingClientRect().height) * 100
  }, SONG_TITLE)
}

/** Both pictures, once neither page moves any more. */
async function takePictures(
  projection: Page,
  control: Page,
): Promise<[Picture, Picture]> {
  // Half as sharp while they still move: four times fewer pixels to encode
  const shoot = (scale: 'css' | 'device' = 'css') =>
    Promise.all([projection, control].map((page) => page.screenshot({ scale })))
  let last = await shoot()
  await expect
    .poll(
      async () => {
        const now = await shoot()
        const still = now.every((picture, i) => picture.equals(last[i]))
        last = now
        return still
      },
      { timeout: 15000, intervals: [250] },
    )
    .toBe(true)
  const preview = await control.getByTestId('live-preview').boundingBox()
  if (!preview) throw new Error('No preview on the page')
  const screen = projection.viewportSize() ?? { width: 0, height: 0 }
  const [onScreen, onControl] = await shoot('device')
  return [
    { png: onScreen, area: inPicture({ x: 0, y: 0, ...screen }) },
    { png: onControl, area: inPicture(preview) },
  ]
}

/**
 * Their pictures compared, taken again while they differ: a busy machine can
 * hold a fade still for longer than two pictures take. A real difference
 * stays.
 */
async function compareScreens(projection: Page, control: Page) {
  for (let attempt = 1; ; attempt++) {
    const [onScreen, inPreview] = await takePictures(projection, control)
    const difference = await comparePictures(control, onScreen, inPreview)
    if (difference.differing < MAX_DIFFERING || attempt === 3) {
      return { onScreen, inPreview, difference }
    }
  }
}

test.describe('The preview looks exactly like the projector', () => {
  for (const projector of PROJECTORS) {
    test(`same picture on a ${projector.name} projector`, async ({
      context,
      page: control,
      request,
    }, testInfo) => {
      test.setTimeout(90_000)
      let shown = projector.slides[0]
      await context.clock.setFixedTime(NOW)
      await keepMessagesAway(context)
      await serveScreen(context, projector.titled)
      const push = await servePresentation(context, () => shown.content)

      const { data: screens } = await (await request.get('/api/screens')).json()
      const main = screens.find(
        (screen: { type: string }) => screen.type === 'primary',
      )
      const projection = await context.newPage()
      await projection.setViewportSize(projector.size)
      await projection.goto(`/screen/${main.id}`)
      await control.setViewportSize({ width: 1920, height: 1080 })
      await control.goto('/present')
      await expect(control.getByTestId('live-preview')).toBeVisible({
        timeout: 15000,
      })

      for (const slide of projector.slides) {
        shown = slide
        push()
        const { onScreen, inPreview, difference } = await compareScreens(
          projection,
          control,
        )
        for (const [name, body] of [
          ['projector', onScreen.png],
          ['preview', inPreview.png],
          ['compared', difference.sheet],
        ] as const) {
          await testInfo.attach(`${slide.name}-${name}.png`, {
            body,
            contentType: 'image/png',
          })
        }
        testInfo.annotations.push({
          type: slide.name,
          description: `${(difference.differing * 100).toFixed(3)}% differs`,
        })
        const [screenRatio, previewRatio] = difference.ratios
        expect
          .soft(
            Math.abs(previewRatio / screenRatio - 1),
            `${slide.name}: the preview's proportions (${previewRatio.toFixed(3)}) are the projector's (${screenRatio.toFixed(3)})`,
          )
          .toBeLessThan(0.01)
        expect
          .soft(
            difference.differing,
            `${slide.name}: share of pixels that differ`,
          )
          .toBeLessThan(MAX_DIFFERING)
        if (!projector.titled) continue
        for (const [where, picture] of [
          ['projector', projection.locator('body')],
          ['preview', control.getByTestId('live-preview')],
        ] as const) {
          // 0.5%: the last line's box is taller than its letters
          expect
            .soft(
              await roomAboveTitle(picture),
              `${slide.name}: the ${where}'s words end above the title`,
            )
            .toBeGreaterThan(-0.5)
        }
      }
    })
  }

  test('a slide whose font comes late looks as it does with the font there', async ({
    context,
    page,
    request,
  }) => {
    // Letters like ț and ă come in a font file of their own, asked for late.
    const LATE_WORDS = 'Știință, țară, țâșnește, ățâță, își înalță'
    const slides = ['Amin', Array(6).fill(LATE_WORDS).join(' ')].map(
      (text, index) => ({
        id: index + 1,
        sortOrder: index,
        content: `<p>${text}</p>`,
        chords: null,
      }),
    )
    let currentSlideIndex = 0
    const shown = () => ({
      type: 'song',
      data: {
        songId: PLAIN_SONG,
        title: SONG_TITLE,
        keyLine: null,
        slides,
        currentSlideIndex,
        background: null,
      },
    })
    await context.clock.setFixedTime(NOW)
    await keepMessagesAway(context)
    const push = await servePresentation(context, shown)
    let letFontIn = () => {}
    const held = new Promise<void>((resolve) => {
      letFontIn = resolve
    })
    await page.route(/fira-sans-latin-ext.*\.woff2/, async (route) => {
      await held
      await route.continue()
    })

    const { data: screens } = await (await request.get('/api/screens')).json()
    const main = screens.find(
      (screen: { type: string }) => screen.type === 'primary',
    )
    const size = { width: 1920, height: 1080 }
    await page.setViewportSize(size)
    // WebKit on GitHub's Ubuntu draws a soft shadow so slowly that the fades
    // stand still for seconds. It changes nothing in how the text is fitted.
    await page.addInitScript(() => {
      const noShadows = new CSSStyleSheet()
      noShadows.replaceSync('* { text-shadow: none !important }')
      document.adoptedStyleSheets = [noShadows]
    })
    await page.goto(`/screen/${main.id}`)
    await expect(
      page.getByText('Amin').filter({ visible: true }).first(),
    ).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    const slide = page
      .getByText(/țâșnește/)
      .filter({ visible: true })
      .first()
    /**
     * Every fade done, the "Amin!" under the words too: one that has yet to
     * start, or that a slow browser holds, looks still as well.
     */
    const fadedIn = () =>
      expect
        .poll(
          () =>
            slide.evaluate((element) => {
              let opacity = 1
              for (let e: Element | null = element; e; e = e.parentElement) {
                opacity *= Number(getComputedStyle(e).opacity)
              }
              return { opacity, fading: document.getAnimations().length }
            }),
          { timeout: 15000 },
        )
        .toEqual({ opacity: 1, fading: 0 })

    const fontAsked = page.waitForRequest(/fira-sans-latin-ext.*\.woff2/)
    currentSlideIndex = 1
    push()
    await fontAsked
    // WebKit says its fonts are ready once before this one is in.
    await fadedIn()
    letFontIn()
    await page.evaluate(() => document.fonts.ready)

    const settled = async (): Promise<Picture> => {
      await fadedIn()
      let last = await page.screenshot({ scale: 'css' })
      await expect
        .poll(
          async () => {
            const now = await page.screenshot({ scale: 'css' })
            const still = now.equals(last)
            last = now
            return still
          },
          { timeout: 15000, intervals: [250] },
        )
        .toBe(true)
      return { png: last, area: { x: 0, y: 0, ...size } }
    }
    const late = await settled()
    await page.reload()
    await fadedIn()
    await page.evaluate(() => document.fonts.ready)
    const { differing, sheet } = await comparePictures(
      page,
      late,
      await settled(),
    )
    // A file, not only an attachment: GitHub keeps a failed test's folder.
    await writeFile(test.info().outputPath('compared.png'), sheet)
    expect(differing).toBeLessThan(MAX_DIFFERING)
  })
})
