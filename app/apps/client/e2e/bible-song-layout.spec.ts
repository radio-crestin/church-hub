import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The Bible has the song page's top bar: the phone's menu, the way back named
 * after where it leads, the title of what is open, and the actions at the
 * right (under them on a phone), all in the same places. Back walks up from a
 * chapter to its book and to the books, or returns to the search a verse was
 * picked from.
 */

const SIZES = [
  { name: 'computer', width: 1440, height: 900, phone: false },
  { name: '390 px phone', width: 390, height: 844, phone: true },
  { name: '360 px phone', width: 360, height: 800, phone: true },
]

async function inRomanian(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
  })
}

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Layout ${Date.now()}`,
      slides: [{ content: 'Primul vers', type: 'verse' }],
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

const back = (page: Page) => page.getByTestId('bible-back')
const title = (page: Page) =>
  page.getByTestId('page-header').getByTestId('page-title')

async function openGenesisOne(page: Page) {
  await page.goto('/bible')
  await page.getByRole('button', { name: 'Geneza', exact: true }).click()
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(
    page.getByTestId('bible-verses-scroll').getByText('La început, Dumnezeu'),
  ).toBeVisible()
}

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).first().boundingBox()
  expect(box, testId).toBeTruthy()
  return box!
}

test.describe('The Bible keeps the song page layout', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page, request }) => {
    await inRomanian(page)
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  for (const size of SIZES) {
    test(`on a ${size.name}, the way back, the title and the bar sit where the song page has them`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height })
      const songId = await createSong(request)
      try {
        await page.goto(`/songs/${songId}`)
        await expect(page.getByTestId('song-back')).toBeVisible({
          timeout: 15000,
        })
        const songBack = await boxOf(page, 'song-back')
        const songTitle = await boxOf(page, 'page-title')
        const songHeader = await boxOf(page, 'page-header')

        await openGenesisOne(page)
        await expect(back(page)).toBeVisible()
        const bibleBack = await boxOf(page, 'bible-back')
        const bibleTitle = await boxOf(page, 'page-title')
        const bibleHeader = await boxOf(page, 'page-header')

        // The way back: same corner, same size.
        expect(Math.abs(bibleBack.x - songBack.x)).toBeLessThanOrEqual(1)
        expect(Math.abs(bibleBack.y - songBack.y)).toBeLessThanOrEqual(1)
        expect(
          Math.abs(bibleBack.height - songBack.height),
        ).toBeLessThanOrEqual(1)
        // The title on the same line, right after it.
        expect(Math.abs(bibleTitle.y - songTitle.y)).toBeLessThanOrEqual(1)
        expect(bibleTitle.x).toBeGreaterThan(bibleBack.x + bibleBack.width)
        // The bar: same place, same height, so the panels start level.
        expect(Math.abs(bibleHeader.y - songHeader.y)).toBeLessThanOrEqual(1)
        expect(
          Math.abs(bibleHeader.height - songHeader.height),
        ).toBeLessThanOrEqual(1)
        await expect(title(page)).toHaveText('Geneza 1')

        if (size.phone) {
          // The menu first, then the way back, as on the song page.
          const menu = await boxOf(page, 'phone-menu-button')
          expect(menu.x).toBeLessThan(bibleBack.x)
          // The actions on their own line under the title.
          const actions = await boxOf(page, 'bible-actions-menu')
          expect(actions.y).toBeGreaterThan(bibleTitle.y + bibleTitle.height)
        } else {
          // The actions at the right of the same line.
          const actions = await boxOf(page, 'bible-actions-menu')
          expect(actions.x).toBeGreaterThan(size.width / 2)
          expect(Math.abs(actions.y - bibleBack.y)).toBeLessThanOrEqual(8)
        }
      } finally {
        await request.delete(`/api/songs/${songId}`)
      }
    })
  }

  test('Back walks up from a chapter to its book and to the books', async ({
    page,
  }) => {
    await openGenesisOne(page)
    // The way back names where it leads; the old one inside the list is gone.
    await expect(back(page)).toHaveText(/^Geneza/)
    await expect(back(page)).toHaveAccessibleName('Înapoi la Geneza')
    await expect(
      page.getByRole('button', { name: 'Înapoi', exact: true }),
    ).toHaveCount(0)

    await back(page).click()
    await expect(title(page)).toHaveText('Geneza')
    await expect(
      page.getByRole('button', { name: '50', exact: true }),
    ).toBeVisible()
    await expect(back(page)).toHaveAccessibleName('Înapoi la Biblia')

    await back(page).click()
    await expect(title(page)).toHaveText('Biblia')
    await expect(
      page.getByRole('button', { name: 'Exodul', exact: true }),
    ).toBeVisible()
    // The books are the top: nowhere further back.
    await expect(back(page)).toHaveCount(0)
  })

  test('with nothing on the screens, Esc goes back too, as the keycap says', async ({
    page,
  }) => {
    await openGenesisOne(page)
    await expect(back(page).getByText('Esc')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(title(page)).toHaveText('Geneza')
  })

  test('a verse picked from a search goes back to the search', async ({
    page,
  }) => {
    await page.goto('/bible')
    const search = page.getByTestId('bible-search')
    const result = page.getByTestId('bible-search-result').first()
    // The search index may still be building on a fresh server: try again.
    await expect(async () => {
      await search.fill('Isus a zis')
      await search.press('Enter')
      await expect(result).toBeVisible({ timeout: 5000 })
    }).toPass({ timeout: 45000 })
    // A search is a level of its own: Back clears it.
    await expect(back(page)).toHaveAccessibleName('Înapoi la Biblia')

    await result.click()
    await expect(title(page)).not.toHaveText('Biblia')
    await expect(back(page)).toHaveAccessibleName('Înapoi la Căutare')

    await back(page).click()
    await expect(search).toHaveValue('Isus a zis')
    await expect(title(page)).toHaveText('Biblia')
    await expect(back(page)).toHaveAccessibleName('Înapoi la Biblia')

    await back(page).click()
    await expect(search).toHaveValue('')
    await expect(page.getByTestId('bible-search-result')).toHaveCount(0)
    await expect(back(page)).toHaveCount(0)
  })

  test("the bar's actions still work: bookmark, the ⋯ menu, the text size", async ({
    page,
    request,
  }) => {
    await openGenesisOne(page)
    const toggle = page.getByTestId('bible-bookmark-toggle')
    await page
      .getByTestId('bible-verses-scroll')
      .getByText('La început, Dumnezeu')
      .click()
    await expect(toggle).toBeEnabled()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    try {
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    } finally {
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    }

    await page.getByTestId('bible-actions-menu').click()
    await expect(page.getByTestId('bible-add-to-schedule')).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(page.getByTestId('bible-font-increase')).toBeVisible()
    await expect(page.getByTestId('bible-font-decrease')).toBeVisible()
    // The verse went to the screens on the click; Esc takes it off.
    await page.keyboard.press('Escape')
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/presentation/state')).json()).data
            .isHidden,
      )
      .toBe(true)
  })
})
