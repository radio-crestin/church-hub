import { PUBLIC_ACCOUNT } from '@church-hub/permissions'
import { type Browser, expect, type Page, test } from '@playwright/test'

/**
 * The side panels' column (Marcaje, Istoric, Programe…) is never wider than
 * 420 px, on a wide screen too: past it a list of titles only gains empty
 * space. Above all for Public, who has no screen column: Marcaje used to
 * take half the page beside the verses. The songs or the verses get the rest.
 */

const SIDE_PANEL_MAX_WIDTH = 420
const VIEWPORT = { width: 1920, height: 1080 }
const uniq = Date.now()
/** A fresh worker's first page can sit on "Starting Church Hub" for a while. */
const FIRST_PAINT = { timeout: 20_000 }

let publicUserId = 0
let songId = 0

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

async function widthOf(page: Page, testId: string) {
  const panel = page.getByTestId(testId)
  await expect(panel).toBeVisible(FIRST_PAINT)
  return (await panel.boundingBox())!.width
}

/** The side column is at most the limit, and narrower than `main`. */
async function expectNarrowSide(page: Page, side: string, main: string) {
  await expect
    .poll(() => widthOf(page, side))
    .toBeLessThanOrEqual(SIDE_PANEL_MAX_WIDTH)
  expect(await widthOf(page, side)).toBeGreaterThan(200)
  expect(await widthOf(page, main)).toBeGreaterThan(await widthOf(page, side))
}

/**
 * Stored column sizes (react-resizable-panels' own: column id to percent)
 * giving the last column 70% of the room, as a device that dragged it wide
 * (or opened the page before the limit) keeps them.
 */
async function storeWideSideColumn(page: Page, workspaceId: string) {
  const changed = await page.evaluate((prefix) => {
    let count = 0
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      const sizes = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<
        string,
        number
      >
      const ids = Object.keys(sizes)
      if (ids.length < 2) continue
      for (const id of ids) sizes[id] = 30 / (ids.length - 1)
      sizes[ids[ids.length - 1]] = 70
      localStorage.setItem(key, JSON.stringify(sizes))
      count++
    }
    return count
  }, `react-resizable-panels:workspace.${workspaceId}.sizes.columns`)
  expect(changed, 'stored column sizes to widen').toBeGreaterThan(0)
}

test.describe('The side panels keep to a width', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 })

  test.beforeAll(async ({ request }) => {
    const created = await request.post('/api/users', {
      data: {
        name: `E2E Public width ${uniq}`,
        permissions: [...PUBLIC_ACCOUNT.permissions],
      },
    })
    expect(created.ok(), await created.text()).toBe(true)
    publicUserId = (await created.json()).data.user.id
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Side width song ${uniq}`,
        slides: [{ content: `Side width line ${uniq}`, sortOrder: 0 }],
      },
    })
    expect(song.ok(), await song.text()).toBe(true)
    songId = (await song.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/users/${publicUserId}`)
    await request.delete(`/api/songs/${songId}`)
  })

  test('Public: Marcaje beside a song and the Bible’s right column stay narrow, even after a wide one was stored', async ({
    browser,
  }) => {
    const context = await signedIn(browser, publicUserId)
    const page = await context.newPage()

    await page.goto(`/songs/${songId}`)
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-slides',
    )
    await storeWideSideColumn(page, 'song-detail')
    await page.reload()
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-slides',
    )

    await page.goto('/bible')
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-navigation',
    )
    await storeWideSideColumn(page, 'bible')
    await page.reload()
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-navigation',
    )
    await context.close()
  })

  test('an operator’s side column keeps to it too, on the songs, a song and the Bible', async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORT)
    await page.goto('/songs')
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-list',
    )
    await page.goto(`/songs/${songId}`)
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-control',
    )
    await page.goto('/bible')
    await expectNarrowSide(
      page,
      'workspace-panel-bookmarks',
      'workspace-panel-navigation',
    )
  })
})
