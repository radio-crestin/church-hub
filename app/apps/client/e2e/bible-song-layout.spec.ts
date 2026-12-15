import { expect, type Page, test } from '@playwright/test'

/**
 * The Bible has the song page's top bar, with a way back named after where it
 * leads. Back (and Esc) walks up from a chapter to its book and to the books,
 * or returns to the search a verse was picked from.
 */

async function inRomanian(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
  })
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

test.describe("The Bible's way back", () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page, request }) => {
    await inRomanian(page)
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test('Back and Esc walk up from a chapter to the books, and back to a search', async ({
    page,
    request,
  }) => {
    await test.step('Back walks up from a chapter to its book and to the books', async () => {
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
    await test.step('with nothing on the screens, Esc goes back too, as the keycap says', async () => {
      await page.evaluate(() => {
        localStorage.clear()
        sessionStorage.clear()
      })
      await request.post('/api/presentation/clear-temporary')
      await openGenesisOne(page)
      await expect(back(page).getByText('Esc')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(title(page)).toHaveText('Geneza')
    })
    await test.step('a verse picked from a search goes back to the search', async () => {
      await page.evaluate(() => {
        localStorage.clear()
        sessionStorage.clear()
      })
      await request.post('/api/presentation/clear-temporary')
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
  })
})
