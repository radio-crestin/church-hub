import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Typing a search in Songs stays quick: the address, which draws the whole
 * page again, takes the search once it runs instead of each of its letters.
 * It still holds what was typed last when a song is opened, so Back finds it.
 */

const stamp = Date.now()
const title = `Adresa cautarii ${stamp}`
/** Takes the caret to a field's end; a Mac's End key scrolls the page instead. */
const FIELD_END = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End'

async function createSong(request: APIRequestContext) {
  const created = await request.post('/api/songs', {
    data: { title, slides: [{ content: `<p>${title}</p>`, sortOrder: 0 }] },
  })
  expect(created.status()).toBe(201)
  return ((await created.json()).data as { id: number }).id
}

test('a search goes into the address once, and Back from its song finds it', async ({
  page,
  request,
}) => {
  const songId = await createSong(request)
  try {
    await setAppLanguage(page, 'en')
    await page.goto('/songs')
    const search = page.getByTestId('songs-search')
    await expect(search).toBeFocused()

    await page.evaluate(() => {
      const addresses: string[] = []
      Object.assign(window, { __addresses: addresses })
      const replace = history.replaceState.bind(history)
      history.replaceState = (state, unused, url) => {
        addresses.push(String(url))
        replace(state, unused, url)
      }
    })
    await page.keyboard.type(title, { delay: 20 })
    await expect(search).toHaveValue(title)
    await expect
      .poll(() => new URL(page.url()).searchParams.get('q'))
      .toBe(title)
    const addresses = await page.evaluate(
      () => (window as unknown as { __addresses: string[] }).__addresses,
    )
    // One for the search; a slow computer may pause long enough for another.
    expect(addresses.length).toBeLessThan(title.length / 3)

    await page.locator('main').getByRole('heading', { name: title }).click()
    await expect(page.getByTestId('page-title')).toHaveText(title)
    await page.goBack()
    await expect(search).toHaveValue(title)
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})

for (const way of ['a click', 'Enter'] as const) {
  test(`a song opened with ${way} right after the last letter stays open, the whole search behind it`, async ({
    page,
    request,
  }) => {
    const songId = await createSong(request)
    try {
      await setAppLanguage(page, 'en')
      await page.goto(`/songs?q=${encodeURIComponent(title)}`)
      const search = page.getByTestId('songs-search')
      const song = page.locator('main').getByRole('heading', { name: title })
      await expect(song).toBeVisible()
      // A song slow to load: the search would run while the list still shows.
      await page.route(`**/api/songs/${songId}*`, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600))
        await route.fallback()
      })

      await search.press(FIELD_END)
      await page.keyboard.type(' x')
      if (way === 'Enter') {
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
      } else await song.click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
      await expect(page.getByTestId('page-title')).toHaveText(title)
      // The search typed just before may not pull the page back: longer than
      // it waits before it goes into the address.
      await page.waitForTimeout(300)
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
      await page.goBack()
      await expect(search).toHaveValue(`${title} x`)
    } finally {
      await request.delete(`/api/songs/${songId}`)
    }
  })
}
