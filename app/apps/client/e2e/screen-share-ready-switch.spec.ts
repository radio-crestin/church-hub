import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  makeJpeg,
  postFrame,
  readCenterPixel,
  startShare,
  stopShare,
} from './helpers/screenShare'

/**
 * A screen share takes over a screen only once its first frame is drawn
 * there: until then the screen keeps what it shows (no black screen, no
 * "waiting" text), then it switches straight to the share. The share goes on
 * the screens with its first frame, and each frame shows the moment it lands
 * (a browser shows an MJPEG part only once the next part's headers arrive).
 */

const PREVIOUS = 'Anunț înainte de partajare'

interface Watch {
  /** The previous content was on screen. */
  previousSeen?: number
  /** It left the screen. */
  previousGone?: number
  /** The share's frame is on screen. */
  frame?: number
  /** Animation frames with neither on screen, after the content came. */
  gapFrames: number
  /** A "waiting" text was ever on screen. */
  waitingText: boolean
}

/**
 * Watches the screen on every animation frame: what it shows, and whether
 * it ever shows neither the previous content nor the share's frame.
 */
async function watchScreen(projection: Page) {
  await projection.addInitScript((previous) => {
    const watch: Watch = { gapFrames: 0, waitingText: false }
    Object.assign(window, { __watch: watch })
    const shown = (element: Element | null) => {
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node)
        if (style.opacity === '0' || style.visibility === 'hidden') return false
      }
      return element !== null
    }
    const tick = () => {
      const previousShown = Array.from(
        document.querySelectorAll('div, p, span'),
      ).some(
        (element) =>
          element.textContent?.trim() === previous &&
          !element.closest('[aria-hidden="true"]') &&
          shown(element),
      )
      const image = document.querySelector<HTMLImageElement>(
        '[data-testid="screen-share-view"] img',
      )
      const frameShown =
        !!image?.complete && image.naturalWidth > 0 && shown(image)
      const now = Date.now()
      if (previousShown) watch.previousSeen ??= now
      if (watch.previousSeen && !previousShown) watch.previousGone ??= now
      if (frameShown) watch.frame ??= now
      if (watch.previousSeen && !watch.frame && !previousShown) {
        watch.gapFrames += 1
      }
      if (/waiting|aștept/i.test(document.body.innerText)) {
        watch.waitingText = true
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, PREVIOUS)
}

function readWatch(projection: Page) {
  return projection.evaluate(
    () => (window as unknown as { __watch: Watch }).__watch,
  )
}

async function openScreenWithAnnouncement(
  page: Page,
  request: APIRequestContext,
) {
  const created = await request.post('/api/screens', {
    data: { name: `E2E Share Switch ${Date.now()}`, type: 'primary' },
  })
  const screenId = (await created.json()).data.id as number
  await request.post('/api/presentation/temporary-announcement', {
    data: { content: `<p>${PREVIOUS}</p>` },
  })
  await watchScreen(page)
  await page.goto(`/screen/${screenId}`)
  await expect
    .poll(async () => (await readWatch(page)).previousSeen, {
      timeout: 15_000,
    })
    .toBeTruthy()
  return screenId
}

async function liveContentType(request: APIRequestContext) {
  const state = await (await request.get('/api/presentation/state')).json()
  return state.data.temporaryContent?.type as string | undefined
}

test.afterEach(async ({ request }) => {
  await stopShare(request).catch(() => undefined)
})

test('a screen keeps its content until the share’s first frame, then switches to it', async ({
  browser,
  request,
}) => {
  const projection = await browser.newPage({
    viewport: { width: 800, height: 450 },
  })
  const screenId = await openScreenWithAnnouncement(projection, request)
  try {
    const token = await startShare(request)

    // The capture is starting: nothing to draw yet, so nothing changes.
    await projection.waitForTimeout(1_000)
    expect(await liveContentType(request)).toBe('announcement')
    const before = await readWatch(projection)
    expect(before.previousGone).toBeUndefined()
    await expect(projection.getByTestId('screen-share-view')).toHaveCount(0)

    // One frame, and only one: it is enough to switch the screen.
    const sentAt = Date.now()
    const jpeg = await makeJpeg(projection, '#10c010')
    expect((await postFrame(request, token, jpeg)).status()).toBe(204)
    const view = projection.getByTestId('screen-share-view')
    await expect
      .poll(() => readCenterPixel(view.locator('img')), { timeout: 5_000 })
      .toEqual(expect.objectContaining({ isGreen: true }))

    // The watcher records it on its next animation frame.
    await expect
      .poll(async () => (await readWatch(projection)).frame)
      .toBeDefined()
    const after = await readWatch(projection)
    test.info().annotations.push({
      type: 'first frame sent → shown',
      description: `${(after.frame ?? 0) - sentAt} ms`,
    })
    // The content left in the same frame the share came, never before it.
    expect(after.previousGone).toBeGreaterThanOrEqual(after.frame ?? 0)
    expect(after.gapFrames).toBe(0)
    expect(after.waitingText).toBe(false)
    expect(await liveContentType(request)).toBe('screen_share')
  } finally {
    await stopShare(request)
    await request.delete(`/api/screens/${screenId}`)
    await projection.close()
  }
})

test('a share that never sends a frame leaves the screens as they are', async ({
  browser,
  request,
}) => {
  const projection = await browser.newPage({
    viewport: { width: 800, height: 450 },
  })
  const screenId = await openScreenWithAnnouncement(projection, request)
  try {
    await startShare(request)
    await projection.waitForTimeout(1_000)
    await stopShare(request)
    await projection.waitForTimeout(500)

    expect(await liveContentType(request)).toBe('announcement')
    const watch = await readWatch(projection)
    expect(watch.previousGone).toBeUndefined()
    expect(watch.waitingText).toBe(false)
    await expect(projection.getByTestId('screen-share-view')).toHaveCount(0)
  } finally {
    await request.delete(`/api/screens/${screenId}`)
    await projection.close()
  }
})

test('a browser operator picks the screen before the share starts', async ({
  page,
}) => {
  // The browser's share dialog stays open until the test answers it.
  await page.addInitScript(() => {
    let answer: (stream: MediaStream) => void = () => undefined
    navigator.mediaDevices.getDisplayMedia = () =>
      new Promise((resolve) => {
        answer = resolve
      })
    Object.assign(window, {
      __pickScreen: () => {
        const canvas = document.createElement('canvas')
        canvas.width = 800
        canvas.height = 450
        const context = canvas.getContext('2d')
        const paint = () => {
          if (!context) return
          context.fillStyle = '#10c010'
          context.fillRect(0, 0, canvas.width, canvas.height)
        }
        paint()
        setInterval(paint, 100)
        answer(canvas.captureStream(10))
      },
    })
  })
  const starts: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/screen-share/start')) {
      starts.push(request.url())
    }
  })

  await setAppLanguage(page, 'en')
  await page.goto('/present')
  await page.getByRole('button', { name: 'Project my screen' }).click()
  await page.waitForTimeout(1_000)
  expect(starts).toHaveLength(0)

  await page.evaluate(() =>
    (window as unknown as { __pickScreen: () => void }).__pickScreen(),
  )
  await expect(
    page.getByRole('button', { name: 'Stop projecting' }),
  ).toBeVisible({
    timeout: 10_000,
  })
  expect(starts).toHaveLength(1)
  await page.getByRole('button', { name: 'Stop projecting' }).click()
  await expect(
    page.getByRole('button', { name: 'Project my screen' }),
  ).toBeVisible()
})
