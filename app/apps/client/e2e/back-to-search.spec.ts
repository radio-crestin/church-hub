import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Back from a song goes to the song search, and from a Bible chapter to the
 * Bible's search and books, also when the menu reopened that song or chapter:
 * never to the page that was open before it. The arrow, the phone's back, the
 * mouse's and Alt+← all go to the same page, and the arrow names it.
 */

const SIZES = [
  { name: 'PC', width: 1400, height: 900, phone: false },
  { name: 'phone', width: 390, height: 844, phone: true },
]
type Size = (typeof SIZES)[number]

/** Every way back there is, on a computer and on a phone. */
const WAYS = {
  'the arrow': (page: Page, arrow: string) => page.getByTestId(arrow).click(),
  'the phone’s or browser’s back': (page: Page) => page.goBack(),
  'the mouse’s back button': (page: Page) =>
    page.evaluate(() => {
      window.dispatchEvent(
        new MouseEvent('mouseup', { button: 3, cancelable: true }),
      )
    }),
  // On a Mac, ⌘[: there Option+← stays with a search field that has the focus.
  'the keyboard’s back': (page: Page) =>
    page.keyboard.press(
      process.platform === 'darwin' ? 'Meta+BracketLeft' : 'Alt+ArrowLeft',
    ),
}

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

const stamp = Date.now()
const songA = { id: 0, title: `Inapoi ${stamp} Alfa` }
const songB = { id: 0, title: `Inapoi ${stamp} Beta` }

async function createSong(request: APIRequestContext, title: string) {
  const created = await request.post('/api/songs', {
    data: { title, slides: [{ content: `<p>${title}</p>`, sortOrder: 0 }] },
  })
  expect(created.status()).toBe(201)
  return ((await created.json()).data as { id: number }).id
}

const clearScreen = (request: APIRequestContext) =>
  request.post('/api/presentation/clear-temporary')

async function startOn(page: Page, size: Size, address: string) {
  await setAppLanguage(page, 'en')
  await page.setViewportSize(size)
  await page.goto(address)
}

/** Presses a page of the menu: the sidebar, a phone's tab bar. */
async function openFromMenu(page: Page, size: Size, id: 'songs' | 'bible') {
  await page
    .getByTestId(size.phone ? `mobile-tab-${id}` : `sidebar-link-${id}`)
    .click()
}

const title = (page: Page) => page.getByTestId('page-title')
const book = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const songRow = (page: Page, name: string) =>
  page.locator('main').getByRole('heading', { level: 3, name })

const expectSong = (page: Page, song: typeof songA) =>
  expect(title(page)).toHaveText(song.title)

/** The song search, as it was left: its text, and the song's row in view. */
async function expectSongSearch(page: Page, query: string, row: string) {
  await expect(page).toHaveURL(/\/songs\/?\?/)
  expect(new URL(page.url()).searchParams.get('q') ?? '').toBe(query)
  await expect(songRow(page, row)).toBeInViewport()
  await expect(page.getByTestId('song-back')).toHaveCount(0)
}

async function readJohn3(page: Page) {
  await book(page, 'Ioan').click()
  await book(page, '3').click()
  await expect(title(page)).toHaveText('Ioan 3')
}

async function expectBibleBooks(page: Page) {
  await expect(title(page)).toHaveText('Bible')
  await expect(page.getByTestId('bible-search')).toBeInViewport()
  await expect(book(page, 'Ioan')).toBeVisible()
  await expect(page.getByTestId('bible-back')).toHaveCount(0)
}

test.describe('Back goes to the section’s own search', () => {
  test.beforeAll(async ({ request }) => {
    songA.id = await createSong(request, songA.title)
    songB.id = await createSong(request, songB.title)
  })

  test.afterEach(({ request }) => clearScreen(request))

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songA.id}`)
    await request.delete(`/api/songs/${songB.id}`)
  })

  for (const size of SIZES) {
    test(`from a song the menu reopened, to the song search (${size.name})`, async ({
      page,
      request,
    }) => {
      test.setTimeout(60_000)
      const query = `Inapoi ${stamp}`
      await clearScreen(request)
      await startOn(page, size, `/songs?q=${encodeURIComponent(query)}`)

      for (const [way, goBack] of Object.entries(WAYS)) {
        await test.step(`by ${way}`, async () => {
          await songRow(page, songA.title).click()
          await expectSong(page, songA)
          await openFromMenu(page, size, 'bible')
          await expect(page).toHaveURL(/\/bible/)
          await openFromMenu(page, size, 'songs')
          await expectSong(page, songA)
          await expect(page.getByTestId('song-back')).toHaveAccessibleName(
            'Back to Songs',
          )
          await goBack(page, 'song-back')
          await expectSongSearch(page, query, songA.title)
        })
      }
      await test.step('from the search itself, to the page before', async () => {
        await page.goBack()
        await expect(page).toHaveURL(/\/bible/)
      })
      await test.step('through another song, to the search too', async () => {
        await page.goForward()
        await songRow(page, songA.title).click()
        await expectSong(page, songA)
        await request.post('/api/presentation/temporary-song', {
          data: { songId: songB.id, slideIndex: 0 },
        })
        if (size.phone) await page.getByTestId('song-actions-menu').click()
        await page.getByTestId('song-open-on-screen').click()
        await expectSong(page, songB)
        await page.goBack()
        await expectSongSearch(page, query, songB.title)
      })
    })

    test(`from a chapter the menu reopened, to the Bible’s books (${size.name})`, async ({
      page,
      request,
    }) => {
      test.setTimeout(60_000)
      await clearScreen(request)
      await startOn(page, size, '/bible')

      for (const [way, goBack] of Object.entries(WAYS)) {
        await test.step(`by ${way}`, async () => {
          await readJohn3(page)
          await openFromMenu(page, size, 'songs')
          await expect(page).toHaveURL(/\/songs/)
          await openFromMenu(page, size, 'bible')
          await expect(title(page)).toHaveText('Ioan 3')
          await expect(page.getByTestId('bible-back')).toHaveAccessibleName(
            'Back to Bible',
          )
          await goBack(page, 'bible-back')
          await expectBibleBooks(page)
        })
      }
      await test.step('from the books themselves, to the page before', async () => {
        await page.goBack()
        await expect(page).toHaveURL(/\/songs/)
      })
      await test.step('come back to, the books stay', async () => {
        await page.goForward()
        await expectBibleBooks(page)
      })
      await test.step('from a verse the screen moved to, to the books', async () => {
        await request.post('/api/presentation/temporary-bible', {
          data: JOHN_3_16,
        })
        await expect(title(page)).toHaveText('Ioan 3')
        await page.goBack()
        await expectBibleBooks(page)
      })
    })
  }

  test('a chapter opened from a search goes back to that search, reopened by the menu too', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const [pc] = SIZES
    await startOn(page, pc, '/bible')
    const search = page.getByTestId('bible-search')
    const result = page.getByTestId('bible-search-result').first()
    // The search index may still be building on a fresh server: try again.
    await expect(async () => {
      await search.fill('Isus a zis')
      await search.press('Enter')
      await expect(result).toBeVisible({ timeout: 5_000 })
    }).toPass({ timeout: 45_000 })
    await result.click()
    await expect(title(page)).not.toHaveText('Bible')
    const chapter = await title(page).innerText()

    await openFromMenu(page, pc, 'songs')
    await expect(page).toHaveURL(/\/songs/)
    await openFromMenu(page, pc, 'bible')
    await expect(title(page)).toHaveText(chapter)
    await expect(page.getByTestId('bible-back')).toHaveAccessibleName(
      'Back to Search',
    )
    await page.goBack()
    await expect(search).toHaveValue('Isus a zis')
    await expect(result).toBeVisible()
  })

  test('a typed reference is one step per level, not one per letter', async ({
    page,
  }) => {
    const [pc] = SIZES
    await startOn(page, pc, '/bible')
    await expectBibleBooks(page)
    await page
      .getByTestId('bible-search')
      .pressSequentially('Ioan 3:16', { delay: 60 })
    await expect(page).toHaveURL(/chapter=3&verse=16/)
    await expect(title(page)).toHaveText('Ioan 3')
    await page.goBack()
    await expect(title(page)).toHaveText('Ioan')
    await page.goBack()
    await expectBibleBooks(page)
  })

  test('the song list keeps its place, far down too', async ({ page }) => {
    const [pc] = SIZES
    await startOn(page, pc, '/songs')
    const rows = page.locator('main [data-index]')
    await expect(rows.first()).toBeVisible()
    // Past the first page the list loads.
    let index = 0
    await expect(async () => {
      await rows.last().scrollIntoViewIfNeeded()
      index = Number(await rows.last().getAttribute('data-index'))
      expect(index).toBeGreaterThan(120)
    }).toPass()
    // One row from here on: the last one changes as the list goes on loading.
    const row = page.locator(`main [data-index="${index}"]`)
    const opened = await row.getByRole('heading', { level: 3 }).innerText()
    await row.click()
    await expect(page.getByTestId('song-back')).toBeVisible()
    await expect(title(page)).toHaveText(opened)

    await openFromMenu(page, pc, 'bible')
    await expect(page).toHaveURL(/\/bible/)
    await openFromMenu(page, pc, 'songs')
    await expect(title(page)).toHaveText(opened)
    await page.goBack()
    await expect(row).toBeInViewport()
    await expect(row).toContainText(opened)
  })

  test('a song opened in a program goes back to it, and the arrow names it', async ({
    page,
    request,
  }) => {
    const [pc] = SIZES
    const program = { id: 0, title: `Inapoi ${stamp} Program` }
    const created = await request.post('/api/schedules', {
      data: { title: program.title },
    })
    program.id = (await created.json()).data.id
    await request.post(`/api/schedules/${program.id}/items`, {
      data: { songId: songA.id },
    })
    try {
      await startOn(page, pc, `/schedules/${program.id}`)
      await page
        .locator('main')
        .getByText(songA.title)
        .first()
        .click({ button: 'middle' })
      await expectSong(page, songA)
      const arrow = page.getByTestId('song-back')
      await expect(arrow).toHaveAccessibleName(`Back to ${program.title}`)
      await test.step('the name holds through a reload', async () => {
        await page.reload()
        await expect(arrow).toHaveAccessibleName(`Back to ${program.title}`)
      })
      await test.step('the closed editor leaves nothing in between', async () => {
        await page.getByTestId('song-edit').click()
        await expect(page).toHaveURL(/edit=/)
        await page.goBack()
        await expect(page).not.toHaveURL(/edit=/)
      })
      await arrow.click()
      await expect(page).toHaveURL(new RegExp(`/schedules/${program.id}`))
    } finally {
      await request.delete(`/api/schedules/${program.id}`)
    }
  })
})
