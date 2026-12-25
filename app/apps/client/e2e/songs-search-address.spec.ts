import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Typing a search in Songs stays quick: the address, which draws the whole
 * page again, takes the search once it runs instead of each of its letters.
 * It still holds what was typed last when a song is opened, so Back finds it.
 */

const stamp = Date.now()
const title = `Adresa cautarii ${stamp}`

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

test('a song opened right after the last letter keeps the whole search behind it', async ({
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

    await search.press('End')
    await page.keyboard.type(' x')
    await song.click()
    await expect(page.getByTestId('page-title')).toHaveText(title)
    await page.goBack()
    await expect(search).toHaveValue(`${title} x`)
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})
