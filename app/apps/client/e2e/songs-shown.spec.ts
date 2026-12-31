import { expect, type Page, test } from '@playwright/test'

import { shownSlide } from './helpers/presented-song'

/**
 * CH-482: Istoric beside the songs. A song shown on the screens is in it at
 * once, on every open page; it is opened or shown again from there, and only
 * a confirmed Clear empties it. How it is kept: songs-shown.api.spec.ts.
 */

const tag = Date.now()
const FIRST = `E2E Slavă Ție ${tag}`
const SECOND = `E2E Aleluia ${tag}`

test.describe.configure({ mode: 'serial' })

test.describe('Istoric of the songs shown', () => {
  const songs: Record<string, number> = {}
  const history = (page: Page) => page.getByTestId('songs-shown-panel')
  const rows = (page: Page) => history(page).getByTestId('song-shown')

  test.beforeAll(async ({ request }) => {
    for (const title of [FIRST, SECOND]) {
      const created = await request.post('/api/songs', {
        data: { title, slides: [{ content: `<p>${title}</p>`, sortOrder: 0 }] },
      })
      expect(created.status()).toBe(201)
      songs[title] = (await created.json()).data.id
    }
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    for (const id of Object.values(songs)) {
      await request.delete(`/api/songs/${id}`)
    }
  })

  test('a song shown is in it at once, and is found, opened and shown again from it', async ({
    page,
    request,
  }) => {
    const show = (title: string) =>
      request.post('/api/presentation/temporary-song', {
        data: { songId: songs[title], slideIndex: 0 },
      })
    await page.goto('/songs')
    await expect(history(page)).toBeVisible()

    await show(FIRST)
    await expect(rows(page).first()).toContainText(FIRST)
    await show(SECOND)
    await expect(rows(page).first()).toContainText(SECOND)
    await expect(rows(page).nth(1)).toContainText(FIRST)
    // With its time of day.
    await expect(rows(page).first()).toContainText(/\d\d:\d\d/)

    await rows(page).nth(1).getByTestId('song-shown-present').click()
    await expect.poll(() => shownSlide(request)).toContain(FIRST)
    await expect(rows(page).first()).toContainText(FIRST)
    await expect(page).toHaveURL(/\/songs(\?|$)/)

    // Enough of them for the search.
    await show(SECOND)
    await expect(rows(page).first()).toContainText(SECOND)
    await page.getByTestId('songs-shown-search').fill(`slava tie ${tag}`)
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).first()).toContainText(FIRST)
    await rows(page).first().getByRole('button').first().click()
    await expect(page).toHaveURL(new RegExp(`/songs/${songs[FIRST]}(\\?|$)`))
  })

  test('Clear asks first: refused it keeps every song, confirmed it empties the list', async ({
    page,
  }) => {
    await page.goto('/songs')
    await expect(rows(page).first()).toContainText(SECOND)
    const count = await rows(page).count()

    await page.getByTestId('songs-shown-clear').click()
    const question = page.getByTestId('songs-shown-clear-confirm')
    await expect(question).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(question).toBeHidden()
    await expect(rows(page)).toHaveCount(count)

    await page.getByTestId('songs-shown-clear').click()
    await question
      .getByRole('button', { name: /^(Clear history|Șterge istoricul)$/ })
      .click()
    await expect(rows(page)).toHaveCount(0)
    await page.reload()
    await expect(history(page)).toBeVisible()
    await expect(rows(page)).toHaveCount(0)
  })
})
