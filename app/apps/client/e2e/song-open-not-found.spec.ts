import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * T-096: clicking a song said "the song doesn't exist" while the song was
 * there. The song page took every failure to load for a missing song:
 * - the computer losing internet: the API is our own server, yet the query
 *   library paused every request and the page saw "no song";
 * - a request that failed or timed out.
 * Only a song the server really doesn't have may say so (and lead back to the
 * list); any other failure keeps the page with a "Try again" button.
 */

const NOT_FOUND_TOAST =
  /Song not found|Cântarea nu a fost găsită|no longer available|nu mai e disponibilă/i

/** Songs made by the running test, deleted after it so no other spec finds them. */
let createdSongIds: number[] = []

/** Letters only: a digit run would fuzzily match other specs' timestamp searches. */
const randomTag = () =>
  Array.from({ length: 8 }, () =>
    String.fromCharCode(97 + Math.floor(Math.random() * 26)),
  ).join('')

async function createSong(request: APIRequestContext, label: string) {
  const title = `T096 ${label} ${randomTag()}`
  const lyric = `Lyric line for ${title}`
  const res = await request.post('/api/songs', {
    data: { title, slides: [{ content: lyric, sortOrder: 0, label: 'V1' }] },
  })
  expect(res.ok()).toBe(true)
  const { id } = (await res.json()).data as { id: number }
  createdSongIds.push(id)
  return { id, title, lyric }
}

const notFoundToast = (page: Page) => page.getByText(NOT_FOUND_TOAST).first()

/** The song page's first verse: only there once the song itself is open. */
const songSlide = (page: Page, lyric: string) =>
  page.getByTestId('song-slide-0').filter({ hasText: lyric })

test.afterEach(async ({ request }) => {
  for (const id of createdSongIds) await request.delete(`/api/songs/${id}`)
  createdSongIds = []
})

test('a song opens unless the server really lacks it: offline, after a failed load, or deleted', async ({
  page,
  request,
}) => {
  await test.step('opens while the computer reports no internet', async () => {
    const song = await createSong(request, 'offline')
    await page.goto(`/songs?q=${encodeURIComponent(song.title)}`)
    const row = page.locator('h3', { hasText: song.title }).first()
    await expect(row).toBeVisible({ timeout: 15000 })

    // What the webview does when Wi-Fi drops: the local server still answers.
    await page.evaluate(() => window.dispatchEvent(new Event('offline')))
    await row.click()

    const lyric = songSlide(page, song.lyric)
    await expect(lyric.or(notFoundToast(page))).toBeVisible({ timeout: 10000 })
    await expect(lyric).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/songs/${song.id}`))
    await expect(notFoundToast(page)).toHaveCount(0)
  })

  await test.step('a failed load offers a retry instead of "not found"', async () => {
    const song = await createSong(request, 'retry')
    const songApi = `**/api/songs/${song.id}`
    await page.route(songApi, (route) => route.abort('failed'))

    await page.goto(`/songs/${song.id}`)
    const loadError = page.getByTestId('song-load-error')
    await expect(loadError.or(notFoundToast(page))).toBeVisible({
      timeout: 20000,
    })
    await expect(loadError).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/songs/${song.id}`))
    await expect(notFoundToast(page)).toHaveCount(0)

    await page.unroute(songApi)
    await page.getByTestId('song-load-retry').click()
    await expect(songSlide(page, song.lyric)).toBeVisible({ timeout: 10000 })
  })

  await test.step('a deleted song says so and leads back to the list', async () => {
    const song = await createSong(request, 'deleted')
    expect((await request.delete(`/api/songs/${song.id}`)).ok()).toBe(true)

    await page.goto(`/songs/${song.id}`)
    await expect(notFoundToast(page)).toBeVisible({ timeout: 10000 })
    await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
  })
})
