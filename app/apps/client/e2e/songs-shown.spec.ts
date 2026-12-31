import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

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

  const show = (request: APIRequestContext, title: string) =>
    request.post('/api/presentation/temporary-song', {
      data: { songId: songs[title], slideIndex: 0 },
    })

  test('a song shown is in it at once, and is found, opened and shown again from it', async ({
    page,
    request,
  }) => {
    await page.goto('/songs')
    await expect(history(page)).toBeVisible()

    await show(request, FIRST)
    await expect(rows(page).first()).toContainText(FIRST)
    await show(request, SECOND)
    await expect(rows(page).first()).toContainText(SECOND)
    await expect(rows(page).nth(1)).toContainText(FIRST)
    // With its time of day.
    await expect(rows(page).first()).toContainText(/\d\d:\d\d/)

    await rows(page).nth(1).getByTestId('song-shown-present').click()
    await expect.poll(() => shownSlide(request)).toContain(FIRST)
    await expect(rows(page).first()).toContainText(FIRST)
    await expect(page).toHaveURL(/\/songs(\?|$)/)

    // Enough of them for the search.
    await show(request, SECOND)
    await expect(rows(page).first()).toContainText(SECOND)
    await page.getByTestId('songs-shown-search').fill(`slava tie ${tag}`)
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).first()).toContainText(FIRST)
    await rows(page).first().getByRole('button').first().click()
    await expect(page).toHaveURL(new RegExp(`/songs/${songs[FIRST]}(\\?|$)`))
  })

  test('one that can’t be read says so and leaves the songs as they are', async ({
    page,
  }) => {
    await page.route('**/api/songs-shown?*', (route) =>
      route.fulfill({ status: 404, json: { error: 'Not found' } }),
    )
    await page.goto('/songs')
    // The app asks again for some seconds first.
    await expect(history(page).getByRole('alert')).toBeVisible({
      timeout: 40_000,
    })
    await expect(page.getByTestId('workspace-panel-list')).toBeVisible()
    await expect(page.getByTestId('workspace-panel-bookmarks')).toBeVisible()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('it opens at the song shown last, wherever the list of songs was', async ({
      page,
      request,
    }) => {
      // More than a screen of them, each its own showing.
      for (let i = 0; i < 20; i++) {
        await show(request, FIRST)
        await show(request, SECOND)
      }
      await page.goto('/songs')
      const list = page.getByTestId('workspace-panel-list')
      await expect(list).toBeVisible()
      await page.getByTestId('workspace-tab-history').click()
      await expect(rows(page).nth(30)).toBeAttached()
      await page.getByTestId('workspace-tab-list').click()

      const top = async () => (await list.boundingBox())!.y
      const before = await top()
      await expect
        .poll(async () => {
          await page.mouse.move(195, 600)
          await page.mouse.wheel(0, 1500)
          return top()
        })
        .toBeLessThan(before - 800)

      await page.getByTestId('workspace-tab-history').click()
      await expect(rows(page).first()).toBeInViewport()
      await expect(rows(page).first()).toContainText(SECOND)
    })
  })

  test('Clear asks first: refused it keeps every song, confirmed it empties the list, and it says when it failed', async ({
    page,
  }) => {
    await page.goto('/songs')
    await expect(rows(page).first()).toContainText(SECOND)
    const count = await rows(page).count()

    const question = page.getByTestId('songs-shown-clear-confirm')
    const confirm = question.getByRole('button', {
      name: /^(Clear history|Șterge istoricul)$/,
    })
    await page.route('**/api/songs-shown', (route) =>
      route.fulfill({ status: 500, json: { error: 'database is locked' } }),
    )
    await page.getByTestId('songs-shown-clear').click()
    await confirm.click()
    await expect(
      page.getByText(
        /Couldn't clear the history|Istoricul nu a putut fi șters/,
      ),
    ).toBeVisible()
    await expect(rows(page)).toHaveCount(count)
    await page.unroute('**/api/songs-shown')

    await page.getByTestId('songs-shown-clear').click()
    await expect(question).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(question).toBeHidden()
    await expect(rows(page)).toHaveCount(count)

    await page.getByTestId('songs-shown-clear').click()
    await confirm.click()
    await expect(rows(page)).toHaveCount(0)
    await page.reload()
    await expect(history(page)).toBeVisible()
    await expect(rows(page)).toHaveCount(0)
  })
})
