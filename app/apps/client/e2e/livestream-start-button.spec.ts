import { expect, type Page, test, type WebSocketRoute } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { copiedText } from './helpers/copied-text'

/**
 * The Live Stream page's top (T-419): one big red button that starts, cancels
 * and stops the livestream and shows on itself which of them it is; the
 * settings buttons above it, all on one row of a big screen. YouTube, OBS and
 * the stream are played by the spec, so nothing real starts.
 */

const STREAM_RED = 'rgb(230, 0, 0)'
const START_PATH = '**/api/livestream/obs/stream/start'
const STOP_PATH = '**/api/livestream/obs/stream/stop'

/** The page with YouTube connected or not, and its socket to speak on. */
async function openLivestream(page: Page, { connected = true } = {}) {
  let socket: WebSocketRoute | undefined
  await page.routeWebSocket(/\/ws(\?|$)/, (route) => {
    route.connectToServer()
    socket = route
  })
  await page.route('**/api/livestream/youtube/status', (route) =>
    route.fulfill({ json: { data: { isAuthenticated: connected } } }),
  )
  await page.goto('/livestream')
  const button = page.getByTestId('stream-button')
  await expect(button).toBeVisible()
  await expect.poll(() => !!socket).toBe(true)

  const send = (type: string, payload: object) =>
    socket?.send(
      JSON.stringify({ type, payload: { ...payload, updatedAt: Date.now() } }),
    )
  return {
    button,
    live: (isLive: boolean, state = 'live') => {
      send('youtube_video_status', {
        broadcastId: 'e2e-broadcast',
        state,
        watchable: state === 'live',
      })
      send('livestream_status', {
        isLive,
        broadcastId: isLive ? 'e2e-broadcast' : null,
        broadcastUrl: null,
        title: isLive ? 'Serviciu divin' : null,
        startedAt: isLive ? Date.now() : null,
      })
    },
    progress: (step: string, more: object = {}) =>
      send('stream_start_progress', { step, progress: 40, ...more }),
    /** The upload to the web runs, with its links, or doesn't. */
    hls: async (state: 'live' | 'idle', more: object = {}) => {
      const upload = { ...LIVE_UPLOAD, state, ...more }
      // Asked again when the other player is chosen.
      await page.route('**/api/livestream/hls/status', (route) =>
        route.fulfill({ json: { data: upload } }),
      )
      send('hls_status', upload)
    },
  }
}

/** An upload to the web that runs. */
const LIVE_UPLOAD = {
  state: 'live',
  folder: 'e2e',
  hlsUrl: 'https://cdn.example.org/master.m3u8',
  watchUrl: null as string | null,
  watchProblem: null as string | null,
  eventsUrl: null,
  hasVideo: true,
  segmentsUploaded: 4,
  segmentsWaiting: 0,
  behindSeconds: 0,
  lastError: null as string | null,
  updatedAt: Date.now(),
}

/** Holds the server's answer to `path` until the returned function is called. */
async function holdAnswer(page: Page, path: string) {
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(path, async (route) => {
    await released
    await route.fulfill({ json: { data: { success: true } } })
  })
  return release
}

/** The animations running on the button now. */
const moving = (page: Page) =>
  page
    .getByTestId('stream-button')
    .evaluate(
      (button) =>
        button
          .getAnimations({ subtree: true })
          .filter((animation) => animation instanceof CSSAnimation).length,
    )

const icon = (page: Page) =>
  page.getByTestId('stream-button').locator('svg').first().innerHTML()

/** The settings buttons, and how many rows they take. */
const settingsCards = (page: Page) =>
  page.getByTestId('stream-settings-links').locator('> *')

const settingsRows = async (page: Page) =>
  new Set(
    await settingsCards(page).evaluateAll((cards) =>
      cards.map((card) => Math.round(card.getBoundingClientRect().top)),
    ),
  ).size

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`the button shows each state on itself (motion: ${reducedMotion})`, async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.emulateMedia({ reducedMotion })
    const { button, live, progress } = await openLivestream(page)
    const icons: string[] = []
    const shows = async (state: string, name: string, moves: boolean) => {
      await expect(button).toHaveAttribute('data-state', state)
      await expect(button).toHaveAccessibleName(name)
      // Off the button: under the mouse its red is the darker one.
      await page.mouse.move(0, 0)
      await expect(button).toHaveCSS('background-color', STREAM_RED)
      const isMoving = moves && reducedMotion === 'no-preference'
      await expect.poll(async () => (await moving(page)) > 0).toBe(isMoving)
      icons.push(await icon(page))
    }

    await shows('idle', 'Start livestream', false)

    // A start: locked until the server reports it, then a press may cancel it.
    const started = await holdAnswer(page, START_PATH)
    await button.click()
    await expect(button).toBeDisabled()
    progress('waiting_for_ready')
    await expect(button).toBeEnabled()
    await shows('starting', 'Starting…', true)

    live(true)
    started()
    progress('completed')
    await shows('live', 'Stop livestream', true)
    const video = page.getByTestId('youtube-video-status')
    await expect(video).toHaveAttribute('data-state', 'live')

    const stopped = await holdAnswer(page, STOP_PATH)
    await button.click()
    await shows('stopping', 'Stopping…', true)
    await expect(button).toBeDisabled()
    // Nothing beside it still says it is live.
    await expect(video).toHaveAttribute('data-state', 'stopping')
    await expect(page.getByTestId('share-message')).not.toContainText('http')
    await expect(page.getByTestId('share-message-copy')).toBeDisabled()

    live(false)
    stopped()
    await shows('idle', 'Start livestream', false)
    expect(new Set(icons).size).toBe(4)
  })
}

test('cancelling a start asks first', async ({ page }) => {
  await setAppLanguage(page, 'en')
  const { button, progress } = await openLivestream(page)
  let stops = 0
  await page.route(STOP_PATH, (route) => {
    stops += 1
    return route.fulfill({ json: { data: { success: true } } })
  })

  progress('waiting_for_ready')
  await expect(button).toHaveAttribute('data-state', 'starting')
  await button.click()
  const dialog = page.getByTestId('cancel-start-dialog')
  await expect(dialog).toBeVisible()
  expect(stops).toBe(0)
  await dialog.getByRole('button', { name: 'Stop livestream' }).click()
  await expect.poll(() => stops).toBe(1)
  progress('cancelled')
  await expect(button).toHaveAttribute('data-state', 'idle')
})

test('with nothing to stream to, the button is locked and says why', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await page.route('**/api/livestream/obs/status', (route) =>
    route.fulfill({
      json: {
        data: { connected: false, host: '', port: 4455, updatedAt: 0 },
      },
    }),
  )
  const { button } = await openLivestream(page, { connected: false })
  await expect(button).toBeDisabled()
  await expect(button).toHaveAccessibleDescription(
    'Connect YouTube or OBS to start the livestream.',
  )
  // No link can come: nothing beside it pretends to wait for one.
  await expect(page.getByTestId('youtube-video-status')).toHaveAttribute(
    'data-state',
    'not-connected',
  )
  await expect(
    page.getByTestId('youtube-player').getByTestId('link-loading'),
  ).toHaveCount(0)
})

test('on a computer the button is big, on the right and below the settings', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await page.setViewportSize({ width: 1920, height: 1080 })
  const { button, live } = await openLivestream(page)
  const box = await button.boundingBox()
  const links = await page
    .getByRole('navigation', { name: 'Livestream settings' })
    .boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(48)
  expect(box?.width).toBeGreaterThanOrEqual(200)
  expect(box?.y).toBeGreaterThan((links?.y ?? 0) + (links?.height ?? 0))
  // Its right edge is the settings row's, live or not.
  const right = async () => {
    const at = await button.boundingBox()
    return Math.round((at?.x ?? 0) + (at?.width ?? 0))
  }
  const edge = Math.round((links?.x ?? 0) + (links?.width ?? 0))
  expect(await right()).toBe(edge)
  live(true)
  await expect(button).toHaveAttribute('data-state', 'live')
  expect(await right()).toBe(edge)
  // What to share is beside it, on its left, as tall and much wider.
  const video = await page.getByTestId('stream-panel').boundingBox()
  const at = await button.boundingBox()
  expect((video?.x ?? 0) + (video?.width ?? 0)).toBeLessThan(at?.x ?? 0)
  expect(video?.y).toBe(at?.y)
  expect(video?.width).toBeGreaterThan(2 * (at?.width ?? 0))
  expect(video?.height).toBe(at?.height)
  const panel = page.getByTestId('stream-panel')
  await expect(panel.getByTestId('share-message')).toBeVisible()
  // The source is a setting: its card above says it, the panel doesn't.
  await expect(panel).not.toContainText('OBS → YouTube')
  await expect(settingsCards(page).first()).toContainText('OBS → YouTube')
})

for (const [device, viewport] of [
  ['computer', { width: 1366, height: 768 }],
  ['phone', { width: 390, height: 844 }],
  ['small phone', { width: 320, height: 568 }],
  ['narrow phone', { width: 360, height: 800 }],
] as const) {
  test.describe(`on a ${device}`, () => {
    // A phone is touched: its buttons are a finger's size.
    test.use({
      hasTouch: device !== 'computer',
      isMobile: device !== 'computer',
    })
    test(`whatever the livestream does, nothing on the page moves (${device})`, async ({
      page,
    }) => {
      await setAppLanguage(page, 'ro')
      await page.setViewportSize(viewport)
      const { button, live, progress, hls } = await openLivestream(page)
      const scenes = page.getByTestId('livestream-scenes')
      await expect(scenes).toBeVisible()
      const video = page.getByTestId('youtube-video-status')
      const places = () =>
        Promise.all(
          [button, page.getByTestId('stream-panel'), scenes].map((part) =>
            part.boundingBox(),
          ),
        )
      const before = await places()
      const icon = () => button.locator('svg').first().boundingBox()
      const iconAt = await icon()
      const stays = async (state: string, videoState: string) => {
        await expect(button).toHaveAttribute('data-state', state)
        await expect(video).toHaveAttribute('data-state', videoState)
        expect(await places()).toEqual(before)
        // Windows rounds the icon's place to another 1/64 of a pixel: less than
        // half a pixel is no move anybody sees.
        expect(await icon()).toEqual({
          ...iconAt,
          x: expect.closeTo(iconAt!.x, 0),
          y: expect.closeTo(iconAt!.y, 0),
        })
        // Every word on how the player does can be read.
        const cut = await page
          .getByTestId('player-status')
          .evaluateAll((all) =>
            all
              .filter((words) => words.scrollHeight > words.clientHeight + 1)
              .map((words) => words.textContent),
          )
        expect(cut).toEqual([])
      }

      await stays('idle', 'idle')
      progress('creating_broadcast')
      await stays('starting', 'waiting')
      progress('delay_before_stream', { secondsLeft: 9, broadcastId: 'e2e' })
      await expect(page.getByTestId('share-message')).toContainText(
        'https://youtu.be/e2e',
      )
      await stays('starting', 'waiting')
      live(true, 'waiting')
      progress('completed')
      await hls('live')
      await stays('live', 'waiting')
      // The other player's side has the same size.
      await page.getByTestId('player-hls').click()
      await expect(page.getByTestId('hls-live-status')).toBeVisible()
      expect(await places()).toEqual(before)
      // The switch and the icons fit in the panel, on one line.
      const lines = await page.getByTestId('stream-panel').evaluate((panel) => {
        const inside = panel.getBoundingClientRect()
        const [first] = panel.querySelectorAll('[role=radiogroup]')
        const middle = (at: DOMRect) => Math.round(at.top + at.height / 2)
        return [...panel.querySelectorAll('button[aria-label], [role=radio]')]
          .filter((button) => !button.matches('[data-testid^=share-message]'))
          .map((button) => button.getBoundingClientRect())
          .filter(
            (at) =>
              at.top < inside.top ||
              at.right > inside.right ||
              middle(at) !== middle(first.getBoundingClientRect()),
          ).length
      })
      expect(lines).toBe(0)
      await page.getByTestId('player-youtube').click()
      for (const state of [
        'needs-go-live',
        'live',
        'no-signal',
        'unknown',
        'ended',
      ]) {
        live(true, state)
        await stays('live', state)
      }
      const stopped = await holdAnswer(page, STOP_PATH)
      await button.click()
      await stays('stopping', 'stopping')
      live(false)
      await hls('idle')
      stopped()
      await stays('idle', 'idle')

      // A start that failed, with the longest words it can have.
      progress('error', {
        problem: {
          kind: 'capture',
          device: 'camera',
          reason: 'busy',
          name: 'Cam Link 4K',
          usedBy: null,
        },
      })
      const error = page.getByTestId('stream-start-error')
      await expect(error).toBeVisible()
      const [buttonAt, sectionAt, scenesAt] = before
      expect(await button.boundingBox()).toEqual(buttonAt)
      expect(await page.getByTestId('stream-panel').boundingBox()).toEqual(
        sectionAt,
      )
      expect(await scenes.boundingBox()).toEqual(scenesAt)
      const words = await error.boundingBox()
      expect((words?.y ?? 0) + (words?.height ?? 0)).toBeLessThanOrEqual(
        scenesAt?.y ?? 0,
      )
      // It hides nothing YouTube says.
      const said = await video.boundingBox()
      expect(words?.y).toBeGreaterThanOrEqual(
        (said?.y ?? 0) + (said?.height ?? 0),
      )
    })
  })
}

for (const [device, viewport] of [
  ['computer', { width: 1280, height: 800 }],
  ['phone', { width: 390, height: 844 }],
] as const) {
  for (const [trouble, status] of [
    [
      'fails',
      {
        watchUrl: 'https://churchhub.example.org/live/AbC123dEf456',
        watchProblem: null,
        lastError: 'Unable to connect. Is the computer able to access the url?',
      },
    ],
    [
      'has no watch page',
      { watchUrl: null, watchProblem: 'lists_files', lastError: null },
    ],
  ] as const) {
    test(`the HLS link can be copied while the upload ${trouble} (${device})`, async ({
      page,
    }) => {
      await setAppLanguage(page, 'ro')
      await page.setViewportSize(viewport)
      await page.route('**/api/livestream/hls/status', (route) =>
        route.fulfill({
          json: {
            data: { ...LIVE_UPLOAD, ...status },
          },
        }),
      )
      await openLivestream(page)
      await page.getByTestId('player-hls').click()
      const copy = page.getByTestId('hls-url-copy')
      await expect(copy).toBeVisible()
      // What a press at its middle lands on: words cut after two lines hide it.
      await expect
        .poll(() =>
          copy.evaluate((link) => {
            const { x, y, width, height } = link.getBoundingClientRect()
            const at = document.elementFromPoint(x + width / 2, y + height / 2)
            return link.contains(at)
          }),
        )
        .toBe(true)
    })
  }
}

test('the switch chooses whose link is shared, YouTube’s until it is changed', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setAppLanguage(page, 'en')
  const watchUrl = 'https://churchhub.example.org/live/AbC123dEf456'
  await page.route('**/api/livestream/hls/status', (route) =>
    route.fulfill({ json: { data: { ...LIVE_UPLOAD, watchUrl } } }),
  )
  const { live } = await openLivestream(page)
  live(true)
  const message = page.getByTestId('share-message')
  const isShared = async (link: string) => {
    await expect(message).toContainText(link)
    // What is copied is what is shown.
    await page.getByTestId('share-message-copy').click()
    await expect.poll(() => copiedText(page)).toBe(await message.innerText())
  }

  await expect(page.getByTestId('player-youtube')).toBeChecked()
  await isShared('https://youtu.be/e2e-broadcast')
  await page.getByTestId('player-hls').click()
  await isShared(watchUrl)
  await expect(message).not.toContainText('youtu.be')

  // Kept for the next time the page is opened.
  await page.reload()
  await expect(page.getByTestId('player-hls')).toBeChecked()
  await expect(message).toContainText(watchUrl)
})

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`a message of several lines shows whole, and starting moves nothing (${viewport.width})`, async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize(viewport)
    await page.route('**/api/livestream/message?*', (route) => {
      const link = new URL(route.request().url()).searchParams.get(
        'broadcastUrl',
      )
      return route.fulfill({
        json: {
          data: {
            message: `Pace tuturor!\nVă așteptăm la programul de azi.\nCu drag, biserica\nDuminica seara 03.01.2027\n${link}\nDoamne ajută!`,
          },
        },
      })
    })
    const { live } = await openLivestream(page)
    const message = page.getByTestId('share-message')
    const scenes = page.getByTestId('livestream-scenes')
    await expect(message).toContainText('Doamne ajută!')
    await expect(scenes).toBeVisible()
    const before = await scenes.boundingBox()
    live(true)
    await expect(message).toContainText('https://youtu.be/e2e-broadcast')
    expect(await scenes.boundingBox()).toEqual(before)
    // Nothing of it is left to scroll to.
    expect(
      await message.evaluate(({ parentElement: box }) =>
        box ? box.scrollHeight - box.clientHeight : -1,
      ),
    ).toBe(0)
  })
}

test('typing before the message is read never replaces it', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  const template = 'Pace! {day}, {date}: {link}'
  let answer = () => {}
  const answered = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route('**/api/livestream/message/template', async (route) => {
    await answered
    await route.fulfill({ json: { data: { template, defaultTemplate: '' } } })
  })
  await openLivestream(page)
  await page.getByTestId('share-message-edit').click()
  await expect(page.getByTestId('edit-message-dialog')).toBeVisible()
  await page.keyboard.type('Un text cu spatii')
  answer()
  const text = page.getByTestId('edit-message-text')
  await expect(text).toHaveValue(template)
  // Then the text is what is typed in.
  await expect(text).toBeFocused()
})

test('a message being edited stays open when a livestream starts elsewhere', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await page.route('**/api/livestream/hls/config', (route) =>
    route.fulfill({ json: { data: { isEnabled: true } } }),
  )
  await page.route('**/api/livestream/source/config', async (route) => {
    const response = await route.fetch()
    const { data } = await response.json()
    return route.fulfill({ json: { data: { ...data, source: 'obs-relay' } } })
  })
  await page.route('**/api/church-videos', (route) =>
    route.fulfill({
      json: {
        data: {
          videos: [],
          hasOlder: false,
          page: null,
          storageRequest: null,
        },
      },
    }),
  )
  const { hls } = await openLivestream(page)
  await page.getByTestId('player-hls').click()
  await page.getByTestId('share-message-edit').click()
  const text = page.getByTestId('edit-message-text')
  await text.fill('Încă scriu…')
  await hls('live', { watchUrl: 'https://churchhub.example.org/live/a' })
  await expect(page.getByTestId('hls-live-status')).toBeAttached()
  await expect(text).toHaveValue('Încă scriu…')
  // An answer still on its way as the test ends has nobody left to go to.
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

test('OBS sending past Church Hub has no web video: the HLS player says what to do, live too', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  const { button, live, hls } = await openLivestream(page)
  await page.getByTestId('player-hls').click()
  live(true)
  await expect(button).toHaveAttribute('data-state', 'live')
  // Nothing goes to the web at all.
  await expect(page.getByTestId('player-status')).toContainText(
    'isn’t on the HLS player',
  )
  // Only the events and the subtitles do.
  await hls('live', { hasVideo: false, hlsUrl: null })
  const step = page.getByTestId('hls-live-status').getByTestId('watch-source')
  await expect(step).toBeVisible()
  await expect(page.getByRole('link', { name: 'Set up OBS' })).toBeVisible()
})

test('on a phone the button is under the top bar, across the page', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await page.setViewportSize({ width: 390, height: 844 })
  const { button } = await openLivestream(page)
  const box = await button.boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(48)
  expect(box?.width).toBeGreaterThan(340)
  await expect(page.getByTestId('livestream-settings-toggle')).toBeVisible()
  await expect(settingsCards(page)).toHaveCount(0)
})

for (const lang of ['en', 'ro'] as const) {
  test(`the five settings buttons share a big screen's one row (${lang})`, async ({
    page,
  }) => {
    await setAppLanguage(page, lang)
    await page.setViewportSize({ width: 1920, height: 1080 })
    await openLivestream(page)
    const cards = settingsCards(page)
    await expect(cards).toHaveCount(5)
    expect(await settingsRows(page)).toBe(1)
    // HLS, the last, is the smallest.
    const widths = await cards.evaluateAll((all) =>
      all.map((card) => card.getBoundingClientRect().width),
    )
    expect(widths.pop()).toBeLessThan(Math.min(...widths))
    // No name is cut off.
    const cut = await cards.evaluateAll((all) =>
      all.flatMap((card) =>
        [...card.querySelectorAll('.truncate')]
          .filter((text) => text.scrollWidth > text.clientWidth)
          .map((text) => text.textContent),
      ),
    )
    expect(cut).toEqual([])
  })
}

test('a smaller window wraps the settings buttons', async ({ page }) => {
  await setAppLanguage(page, 'en')
  await page.setViewportSize({ width: 1100, height: 800 })
  await openLivestream(page)
  await expect(settingsCards(page)).toHaveCount(5)
  expect(await settingsRows(page)).toBe(2)
})
