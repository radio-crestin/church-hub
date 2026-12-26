import { WORSHIP_TEAM_LEAD_ACCOUNT } from '@church-hub/permissions'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The worship team lead makes the presentation: a new one, a song from the
 * add menu, a verse from the Bible, the two swapped by dragging. It may
 * not present it: a click on a step puts nothing up, and no control that
 * presents is there.
 */

const uniq = Date.now()
const SONG = `E2E Worship program song ${uniq}`
const TITLE = `E2E Worship program ${uniq}`

let userId = 0
let songId = 0
let programId = 0

interface Item {
  itemType: string
  songId?: number | null
}

async function programItems(request: APIRequestContext): Promise<Item[]> {
  const response = await request.get(`/api/schedules/${programId}`)
  return ((await response.json()).data.items ?? []) as Item[]
}

/** Every request the page sends that would change what the screens show. */
function presentRequests(page: Page): string[] {
  const sent: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() !== 'GET' && pathname.startsWith('/api/presentation'))
      sent.push(`${request.method()} ${pathname}`)
  })
  return sent
}

test.beforeAll(async ({ request }) => {
  const created = await request.post('/api/users', {
    data: {
      name: `E2E Worship lead programs ${uniq}`,
      permissions: [...WORSHIP_TEAM_LEAD_ACCOUNT.permissions],
    },
  })
  expect(created.ok(), await created.text()).toBe(true)
  userId = (await created.json()).data.user.id
  const song = await request.post('/api/songs', {
    data: { title: SONG, slides: [{ content: 'Aleluia', sortOrder: 0 }] },
  })
  expect(song.ok(), await song.text()).toBe(true)
  songId = (await song.json()).data.id
})

test.afterAll(async ({ request }) => {
  if (programId) await request.delete(`/api/schedules/${programId}`)
  await request.delete(`/api/songs/${songId}`).catch(() => {})
  await request.delete(`/api/users/${userId}`).catch(() => {})
})

test('the worship team lead makes a presentation, fills it in and reorders it, and cannot present it', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000)
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok(), await login.text()).toBe(true)
  const page = await context.newPage()
  const sent = presentRequests(page)

  // A new presentation.
  await page.goto('/schedules')
  await page.getByRole('button', { name: 'New presentation' }).click()
  await page.locator('#schedule-title').fill(TITLE)
  await page.getByRole('button', { name: 'Save' }).click()
  await page.waitForURL(/\/schedules\/\d+/)
  programId = Number(new URL(page.url()).pathname.split('/').pop())

  // A song, from the add menu.
  await page.getByTestId('schedule-add-item').click()
  const addMenu = page.getByTestId('add-schedule-item-modal')
  await addMenu.getByTestId('add-schedule-item-song').click()
  const search = addMenu.getByTestId('song-picker-search')
  await search.fill(SONG)
  await expect(addMenu.getByText(SONG).first()).toBeVisible()
  await search.press('Enter')
  await expect(
    addMenu.getByTestId('add-schedule-item-preview-add'),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(addMenu).toBeHidden()
  await expect.poll(async () => (await programItems(request)).length).toBe(1)

  // A verse, from the Bible.
  await page.goto('/bible')
  await page.getByRole('button', { name: 'Ioan', exact: true }).first().click()
  await page.getByRole('button', { name: '3', exact: true }).first().click()
  const verse = page
    .getByTestId('bible-verse-row')
    .filter({ hasText: 'Fiindcă atât de mult' })
  await expect(verse).toBeVisible({ timeout: 15_000 })
  await verse.click({ button: 'right' })
  await page
    .getByTestId('verse-context-menu')
    .getByTestId('add-to-program')
    .click()
  await page
    .getByTestId('verse-context-menu-submenu')
    .getByTestId('add-to-program-option')
    .filter({ hasText: TITLE })
    .click()
  await expect.poll(async () => (await programItems(request)).length).toBe(2)
  expect((await programItems(request))[0].songId).toBe(songId)

  // The verse goes first: dragged above the song.
  await page.goto(`/schedules/${programId}`)
  const rows = page.getByTestId('schedule-item')
  await expect(rows).toHaveCount(2, { timeout: 15_000 })
  const handle = rows.nth(1).locator('[aria-roledescription="sortable"]')
  const from = await handle.boundingBox()
  const to = await rows.first().boundingBox()
  if (!from || !to) throw new Error('drag targets not laid out')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 20)
  await page.mouse.move(to.x + to.width / 2, to.y + 2, { steps: 10 })
  await page.mouse.up()
  await expect
    .poll(async () => (await programItems(request))[1]?.songId, {
      timeout: 10_000,
    })
    .toBe(songId)

  // Presenting is not theirs: no control for it, and a click on a step
  // puts nothing up.
  for (const testId of ['schedule-preview-next', 'schedule-run-button']) {
    await expect(page.getByTestId(testId)).toHaveCount(0)
  }
  await rows.first().click()
  await rows.nth(1).click()
  await page.keyboard.press('ArrowDown')
  // Nothing may be sent: longer than a press takes to.
  await page.waitForTimeout(1_000)
  expect(sent).toEqual([])
  await context.close()
})
