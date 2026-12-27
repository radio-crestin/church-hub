import { PUBLIC_ACCOUNT } from '@church-hub/permissions'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Public (songs and the Bible, nothing of the screens) reads the songs and
 * the verses, and that is all: Songs and Bible draw no section of what the
 * screen shows, no previous or next, and a slide or a verse is text, not
 * something to click. The page asks nothing of the live state, and the
 * server sends none to it either. An admin still sees the screen and
 * presents from the same pages.
 */

const uniq = Date.now()
const FIRST = `Read-only first line ${uniq}`
const SECOND = `Read-only second line ${uniq}`
const VIEWPORT = { width: 1440, height: 900 }

let publicUserId = 0
let songId = 0

/** A browser signed in as `userId`, in English. */
async function signedIn(browser: Browser, userId: number) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    locale: 'en-US',
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok(), await login.text()).toBe(true)
  return context
}

/** Everything the page asks of `/api/presentation`, and the live state the server pushes to it. */
function watchLiveState(page: Page) {
  const asked: string[] = []
  const pushed: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/presentation'))
      asked.push(`${request.method()} ${pathname}`)
  })
  page.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      const text = typeof payload === 'string' ? payload : payload.toString()
      const type = /"type":"([a-z_]+)"/.exec(text)?.[1]
      if (
        type === 'presentation_state' ||
        type === 'slide_highlights_updated' ||
        type === 'verse_loop_timer'
      )
        pushed.push(type)
    })
  })
  return { asked, pushed }
}

async function liveState(request: APIRequestContext) {
  const response = await request.get('/api/presentation/state')
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data as {
    temporaryContent: { type: string; data: Record<string, unknown> } | null
  }
}

test.describe('Songs and Bible for who may not see or present', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 })
  /** A fresh worker's first page can sit on "Starting Church Hub" for a while. */
  const FIRST_PAINT = { timeout: 20_000 }

  test.beforeAll(async ({ request }) => {
    const created = await request.post('/api/users', {
      data: {
        name: `E2E Public ${uniq}`,
        permissions: [...PUBLIC_ACCOUNT.permissions],
      },
    })
    expect(created.ok(), await created.text()).toBe(true)
    publicUserId = (await created.json()).data.user.id
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Read-only song ${uniq}`,
        slides: [
          { content: FIRST, sortOrder: 0 },
          { content: SECOND, sortOrder: 1 },
        ],
      },
    })
    expect(song.ok(), await song.text()).toBe(true)
    songId = (await song.json()).data.id
    await request.post('/api/presentation/clear-temporary')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/users/${publicUserId}`)
    await request.delete(`/api/songs/${songId}`)
  })

  test('Public reads a song: no screen section, no previous or next, slides not clickable', async ({
    browser,
    request,
  }) => {
    const context = await signedIn(browser, publicUserId)
    const page = await context.newPage()
    const { asked, pushed } = watchLiveState(page)

    await page.goto(`/songs/${songId}`)
    const slide = page.getByTestId('song-slide-0')
    await expect(slide).toContainText(FIRST, FIRST_PAINT)
    await expect(page.getByTestId('song-control-panel')).toHaveCount(0)
    await expect(page.getByTestId('live-preview')).toHaveCount(0)
    await expect(page.getByTestId('live-preview-message')).toHaveCount(0)
    await expect(page.getByTestId('song-control-prev')).toHaveCount(0)
    await expect(page.getByTestId('song-control-next')).toHaveCount(0)

    // Text, not a button: no hover, nothing to press.
    expect(await slide.evaluate((el) => el.tagName)).toBe('DIV')
    await expect(slide).not.toHaveClass(/hover:/)
    await slide.click()
    await slide.dblclick()
    await page.keyboard.press('Enter')

    // Meanwhile the screens change: none of it reaches Public.
    const shown = await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 1 },
    })
    expect(shown.ok(), await shown.text()).toBe(true)
    // The page may not take it down: longer than its answer to a change takes.
    await page.waitForTimeout(2_000)
    expect((await liveState(request)).temporaryContent?.data).toMatchObject({
      songId,
      currentSlideIndex: 1,
    })
    expect(asked).toEqual([])
    expect(pushed).toEqual([])
    await context.close()
  })

  test('Public reads the Bible: no screen section, verses not clickable', async ({
    browser,
    request,
  }) => {
    await request.post('/api/presentation/clear-temporary')
    const context = await signedIn(browser, publicUserId)
    const page = await context.newPage()
    const { asked, pushed } = watchLiveState(page)

    await page.goto('/bible')
    await page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
      .click()
    await page.getByRole('button', { name: '1', exact: true }).first().click()
    const verse = page.locator('[data-verse="1"]').first()
    await expect(verse).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('live-preview')).toHaveCount(0)
    await expect(page.getByTestId('live-preview-message')).toHaveCount(0)
    await expect(page.getByTestId('bible-preview-settings')).toHaveCount(0)

    expect(await verse.evaluate((el) => el.tagName)).toBe('DIV')
    await expect(verse).not.toHaveClass(/hover:/)
    await verse.click()
    await verse.dblclick()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowDown')
    // Longer than presenting takes, were one of them allowed to.
    await page.waitForTimeout(1_500)

    // Nothing went up, and the verse isn't drawn as if it had.
    expect((await liveState(request)).temporaryContent).toBeNull()
    await expect(verse).not.toHaveClass(/ring-live/)
    expect(asked).toEqual([])
    expect(pushed).toEqual([])
    await context.close()
  })

  test('the server refuses Public the live state', async ({ browser }) => {
    const context = await signedIn(browser, publicUserId)
    for (const path of ['state', 'highlights', 'verse-loop']) {
      const response = await context.request.get(`/api/presentation/${path}`)
      expect(response.status(), path).toBe(403)
    }
    await context.close()
  })

  test('an admin still sees the screen and presents from a slide and a verse', async ({
    page,
    request,
  }) => {
    await request.post('/api/presentation/clear-temporary')
    await page.setViewportSize(VIEWPORT)
    await page.goto(`/songs/${songId}`)
    const slide = page.getByTestId('song-slide-1')
    await expect(slide).toBeVisible(FIRST_PAINT)
    await expect(page.getByTestId('song-control-panel')).toBeVisible()
    expect(await slide.evaluate((el) => el.tagName)).toBe('BUTTON')
    await slide.dblclick()
    await expect
      .poll(async () => (await liveState(request)).temporaryContent?.data)
      .toMatchObject({ songId, currentSlideIndex: 1 })
    await expect(page.getByTestId('live-preview')).toBeVisible()

    await page.goto('/bible')
    await page
      .getByRole('button', { name: 'Geneza', exact: true })
      .first()
      .click()
    await page.getByRole('button', { name: '1', exact: true }).first().click()
    const verse = page.locator('button[data-verse="2"]').first()
    await expect(verse).toBeVisible({ timeout: 15_000 })
    await verse.click()
    await expect
      .poll(async () => (await liveState(request)).temporaryContent?.type)
      .toBe('bible')
    await expect(page.getByTestId('bible-preview-settings')).toBeVisible()
  })
})
