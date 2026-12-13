import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, type Page, test } from '@playwright/test'

/**
 * The bundled Bible and songs write Romanian's ș ț with a comma below, not
 * the cedilla ş ţ, and a song title its lyrics spell with diacritics has
 * them. Search finds both however the letters are typed: with comma-below
 * letters, with cedillas (an old keyboard) or without diacritics.
 */

const CEDILLA = /[şţŞŢ]/

const fixture = (name: string) =>
  fileURLToPath(
    new URL(`../../server/src/db/fixtures/${name}`, import.meta.url),
  )

const GENESIS_1_1 = 'La început, Dumnezeu a făcut cerurile și pământul.'

/** The bundled title "Cand ma striga sfantul Miel", as its lyrics spell it. */
const FIXED_TITLE = 'Când mă strigă sfântul Miel'
/** A bundled title that had cedillas. */
const COMMA_BELOW_TITLE = 'Mare e Domnul și de laudă e demn'

async function firstBibleResult(page: Page, query: string) {
  await page
    .getByPlaceholder(/search|caută/i)
    .first()
    .fill(query)
  await page.keyboard.press('Enter')
  const reference = page.getByTestId('bible-search-result-reference').first()
  await expect(reference).toBeVisible({ timeout: 15000 })
  return page.locator('button', { has: reference }).first()
}

test('the bundled Bible and songs have no cedilla letters', () => {
  for (const name of ['default-bibles.json', 'default-songs.json']) {
    expect(CEDILLA.test(readFileSync(fixture(name), 'utf8')), name).toBe(false)
  }
})

test('the Romanian Bible names its books with comma-below letters', async ({
  request,
}) => {
  const translations = (await (
    await request.get('/api/bible/translations')
  ).json()) as { data: { id: number; language: string }[] }
  const romanian = translations.data.find((t) => t.language === 'ro')
  expect(romanian).toBeDefined()
  const books = (await (
    await request.get(`/api/bible/books/${romanian?.id}`)
  ).json()) as { data: { bookName: string }[] }
  const names = books.data.map((book) => book.bookName)
  expect(names).toEqual(
    expect.arrayContaining(['1 Împărați', '2 Împărați', 'Țefania']),
  )
  expect(names.filter((name) => CEDILLA.test(name))).toEqual([])
})

test.describe('Bible search finds a verse with comma-below letters', () => {
  for (const query of [
    'cerurile și pământul',
    'cerurile şi pământul',
    'cerurile si pamantul',
  ]) {
    test(`typed "${query}"`, async ({ page }) => {
      await page.goto('/bible')
      const first = await firstBibleResult(page, query)
      await expect(first).toContainText('Geneza 1:1')
      await expect(first).toContainText(GENESIS_1_1)
    })
  }
})

test.describe('Song search finds the bundled titles with their letters', () => {
  for (const [title, queries] of [
    [FIXED_TITLE, ['Cand ma striga sfantul Miel', FIXED_TITLE]],
    [
      COMMA_BELOW_TITLE,
      [
        COMMA_BELOW_TITLE,
        'Mare e Domnul şi de laudă e demn',
        'mare e domnul si de lauda e demn',
      ],
    ],
  ] as const) {
    for (const query of queries) {
      test(`"${query}" finds "${title}"`, async ({ page }) => {
        await page.goto('/songs')
        await page.getByPlaceholder(/search songs|caută cântări/i).fill(query)
        await expect(page.getByTestId('song-card-title').first()).toHaveText(
          title,
        )
      })
    }
  }
})
