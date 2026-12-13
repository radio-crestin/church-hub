import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Songs and Bible in the navigation reopen the page last open on them, never
 * the item on the screen; the header's "open what's on screen" button goes
 * there, shown only while a song (or a verse) is on the screen. The last page
 * is kept on the device, so it survives a reload, and a song deleted meanwhile
 * falls back to the list without an error.
 */

const DESKTOP = { width: 1400, height: 900 }
const PHONE = { width: 360, height: 740 }

/** Ioan 3:16 in the test database's first translation. */
const JOHN_3_16 = {
  verseId: 9138,
  reference: 'Ioan 3:16',
  text: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
  translationAbbreviation: 'VDC',
  bookName: 'Ioan',
  translationId: 1,
  bookId: 43,
  bookCode: 'JHN',
  chapter: 3,
  currentVerseIndex: 15,
}

async function createSong(request: APIRequestContext, title: string) {
  const created = await request.post('/api/songs', {
    data: { title, slides: [{ content: `<p>${title}</p>`, sortOrder: 0 }] },
  })
  expect(created.status()).toBe(201)
  return ((await created.json()).data as { id: number }).id
}

const presentSong = (request: APIRequestContext, songId: number) =>
  request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })

const presentJohn316 = (request: APIRequestContext) =>
  request.post('/api/presentation/temporary-bible', { data: JOHN_3_16 })

const clearScreen = (request: APIRequestContext) =>
  request.post('/api/presentation/clear-temporary')

/** A fresh device: nothing remembered, nothing on the screen. */
async function freshDevice(page: Page, viewport = DESKTOP) {
  await setAppLanguage(page, 'en')
  await page.setViewportSize(viewport)
  await clearScreen(page.request)
  await page.goto('/')
  await page.evaluate(() => localStorage.removeItem('church-hub-last-visited'))
}

async function openSong(page: Page, songId: number, title: string) {
  await page.goto(`/songs/${songId}`)
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}

/** Walks the Bible from its book list down to a chapter of John. */
async function readJohn(page: Page, chapter: number) {
  await page.getByRole('button', { name: 'Ioan', exact: true }).click()
  await page.getByRole('button', { name: String(chapter), exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`chapter=${chapter}(&|$)`))
  await expect(page.locator('[data-verse]').first()).toBeVisible()
}

/** Moves focus with Tab from the page's title until `control` has it. */
async function tabTo(page: Page, control: Locator) {
  await page.locator('main h1').first().click()
  for (let presses = 0; presses < 20; presses++) {
    await page.keyboard.press('Tab')
    if (await control.evaluate((el) => el === document.activeElement)) return
  }
  throw new Error('Tab never reached the control')
}

/** Wholly on a 360px screen, and so tappable there. */
async function expectWithinPhone(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 1 })
  const box = await control.boundingBox()
  expect(box && box.x + box.width).toBeLessThanOrEqual(PHONE.width)
}

const nav = (page: Page, id: 'songs' | 'bible') =>
  page.getByTestId(`sidebar-link-${id}`)

const songUrl = (songId: number) => new RegExp(`/songs/${songId}(\\?|$)`)

test.describe('Songs and Bible reopen the last page', () => {
  const stamp = Date.now()
  const songA = { id: 0, title: `E2E Last Page A ${stamp}` }
  const songB = { id: 0, title: `E2E Last Page B ${stamp}` }

  test.beforeAll(async ({ request }) => {
    songA.id = await createSong(request, songA.title)
    songB.id = await createSong(request, songB.title)
  })

  test.afterEach(async ({ request }) => {
    await clearScreen(request)
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songA.id}`)
    await request.delete(`/api/songs/${songB.id}`)
  })

  test('Songs reopens the song last open, not the one on the screen', async ({
    page,
    request,
  }) => {
    await freshDevice(page)
    await openSong(page, songA.id, songA.title)
    await presentSong(request, songB.id)

    await nav(page, 'bible').click()
    await expect(page).toHaveURL(/\/bible/)
    await nav(page, 'songs').click()
    await expect(page).toHaveURL(songUrl(songA.id))
    await expect(page.getByRole('heading', { name: songA.title })).toBeVisible()

    // B on the screen: the header goes to it, by keyboard too.
    const openB = page.getByTestId('song-open-on-screen')
    await expect(openB).toHaveAccessibleName(
      `Open what’s on screen: ${songB.title}`,
    )
    await tabTo(page, openB)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(songUrl(songB.id))
    // B's own page has nothing to go to.
    await expect(page.getByTestId('song-open-on-screen')).toHaveCount(0)

    // Songs pressed on Songs goes back to the list, which offers B too...
    await nav(page, 'songs').click()
    await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
    const fromList = page.getByTestId('songs-open-on-screen')
    await expect(fromList).toBeVisible()

    // ...until nothing is on the screen.
    await clearScreen(request)
    await expect(fromList).toHaveCount(0)

    // The list is now the page Songs reopens.
    await nav(page, 'bible').click()
    await nav(page, 'songs').click()
    await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
  })

  test('the last song survives a reload', async ({ page }) => {
    await freshDevice(page)
    await openSong(page, songA.id, songA.title)

    await page.goto('/present')
    await page.reload()
    await nav(page, 'songs').click()
    await expect(page).toHaveURL(songUrl(songA.id))
  })

  test('a deleted last song falls back to the list, without an error', async ({
    page,
    request,
  }) => {
    const gone = { id: 0, title: `E2E Last Page Gone ${stamp}` }
    gone.id = await createSong(request, gone.title)
    await freshDevice(page)
    await openSong(page, gone.id, gone.title)
    await nav(page, 'bible').click()
    await expect(page).toHaveURL(/\/bible/)

    await request.delete(`/api/songs/${gone.id}`)
    await nav(page, 'songs').click()

    await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
    await expect(page.getByTestId('songs-actions-menu')).toBeVisible()
    await expect(page.getByText('no longer available')).toHaveCount(0)
    expect(
      await page.evaluate(() =>
        localStorage.getItem('church-hub-last-visited'),
      ),
    ).not.toContain(String(gone.id))
  })

  test('Bible reopens the chapter last read, not the verse on the screen', async ({
    page,
    request,
  }) => {
    await freshDevice(page)
    await presentJohn316(request)

    // Nothing read here yet: the book list, not the verse on the screen.
    await nav(page, 'bible').click()
    await expect(
      page.getByRole('button', { name: 'Ioan', exact: true }),
    ).toBeVisible()
    await expect(page).not.toHaveURL(/chapter=/)

    await readJohn(page, 1)
    await nav(page, 'songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await nav(page, 'bible').click()
    await expect(page).toHaveURL(/chapter=1(&|$)/)

    const openVerse = page.getByTestId('bible-open-on-screen')
    await expect(openVerse).toHaveAccessibleName(
      'Open what’s on screen: Ioan 3:16',
    )
    await openVerse.click()
    await expect(page).toHaveURL(/chapter=3&verse=16/)
    // Ioan 3:16 is the verse ringed as live.
    await expect(
      page.locator('[data-verse="16"][class*="ring-live"]'),
    ).toBeInViewport()

    await clearScreen(request)
    await expect(openVerse).toHaveCount(0)
  })

  test('the last chapter survives a reload', async ({ page }) => {
    await freshDevice(page)
    await page.goto('/bible')
    await readJohn(page, 2)

    await page.goto('/present')
    await page.reload()
    await nav(page, 'bible').click()
    await expect(page).toHaveURL(/chapter=2(&|$)/)
    await expect(page.locator('[data-verse]').first()).toBeVisible()
  })

  test('on a phone, the tabs reopen the last pages and the buttons fit', async ({
    page,
    request,
  }) => {
    await freshDevice(page, PHONE)
    await presentSong(request, songB.id)
    await openSong(page, songA.id, songA.title)

    // The song page's own controls stand in for the tab bar: leave it for
    // the Bible another way, then come back through the tabs.
    await page.goto('/bible')
    await readJohn(page, 2)
    await page.getByTestId('mobile-tab-songs').click()
    await expect(page).toHaveURL(songUrl(songA.id))
    await expectWithinPhone(page.getByTestId('song-open-on-screen'))

    await page.goto('/songs?fromSong=true')
    await page.getByTestId('mobile-tab-bible').click()
    await expect(page).toHaveURL(/chapter=2(&|$)/)

    await presentJohn316(request)
    const openVerse = page.getByTestId('bible-open-on-screen')
    await expectWithinPhone(openVerse)
    await openVerse.click()
    await expect(page).toHaveURL(/chapter=3&verse=16/)
  })
})
