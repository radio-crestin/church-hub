import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * A church's library of hundreds of tracks stays quick: the list holds only
 * the rows on screen, whatever its length, and still reaches every track.
 */

const TRACKS = 400
const trackName = (n: number) => `Big library ${String(n).padStart(3, '0')}`

/** The server's own first track, as many times over as a church has. */
async function fillLibrary(page: Page) {
  await page.route('**/api/music/files*', async (route) => {
    const url = new URL(route.request().url())
    const search = (url.searchParams.get('search') ?? '').toLowerCase()
    url.searchParams.delete('search')
    const response = await route.fetch({ url: url.href })
    const body = (await response.json()) as { data: object[] }
    const data = Array.from({ length: TRACKS }, (_, at) => ({
      ...body.data[0],
      id: 100_000 + at,
      title: trackName(at + 1),
      song: null,
    })).filter(({ title }) => title.toLowerCase().includes(search))
    await route.fulfill({ response, json: { ...body, data } })
  })
}

const rows = (page: Page) => page.getByTestId('music-track-row')
const row = (page: Page, n: number) =>
  rows(page).filter({ hasText: trackName(n) })

for (const size of [
  { name: 'PC', width: 1400, height: 900 },
  { name: 'phone', width: 390, height: 844 },
]) {
  test(`a big library draws only the tracks on screen (${size.name})`, async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize(size)
    await fillLibrary(page)
    await page.goto('/music')

    await expect(row(page, 1)).toBeInViewport({ timeout: 20_000 })
    expect(await rows(page).count()).toBeLessThan(60)

    await test.step('it is as long as all its tracks, so the scrollbar tells where you are', async () => {
      const long = await page
        .getByTestId('music-track-list')
        .evaluate((list) => list.getBoundingClientRect().height)
      const [first, tenth] = await Promise.all(
        [1, 10].map(async (n) => (await row(page, n).boundingBox())!.y),
      )
      const all = ((tenth! - first!) / 9) * TRACKS
      expect(Math.abs(long - all)).toBeLessThan(all / 100)
    })

    await test.step('scrolling reaches the last track, and comes back', async () => {
      await rows(page).nth(3).hover()
      await expect
        .poll(async () => {
          await page.mouse.wheel(0, 4000)
          return row(page, TRACKS).count()
        })
        .toBe(1)
      await expect(row(page, TRACKS)).toBeInViewport()
      expect(await rows(page).count()).toBeLessThan(60)

      await expect
        .poll(async () => {
          await page.mouse.wheel(0, -4000)
          return row(page, 1).count()
        })
        .toBe(1)
      await expect(row(page, 1)).toBeInViewport()
    })

    await test.step('a search shows its tracks, from the first', async () => {
      await page
        .getByTestId('music-track-panel')
        .getByRole('textbox')
        .fill('library 39')
      await expect(rows(page)).toHaveCount(10)
      await expect(row(page, 390)).toBeInViewport()
    })
  })
}
