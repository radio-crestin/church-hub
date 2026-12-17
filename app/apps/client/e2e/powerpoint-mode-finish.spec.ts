import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The song page in the PowerPoint layout ("Aspect PowerPoint"): what the
 * filmstrip marks live while a song runs, once it has run to its end and
 * while the projection is hidden.
 */

async function createSong(request: APIRequestContext, slideCount: number) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E PP finish ${Date.now()}`,
      slides: Array.from({ length: slideCount }, (_, i) => ({
        content: `Slide ${i + 1}`,
        sortOrder: i,
      })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number }
}

async function openInPowerPointLayout(page: Page, songId: number) {
  await setAppLanguage(page, 'ro')
  await page.addInitScript(() => {
    window.localStorage.setItem('song-editor-layout', 'powerpoint')
  })
  await page.goto(`/songs/${songId}`)
}

const thumbnails = (page: Page) => page.getByTestId('stage-thumbnail')
const liveMarkers = (page: Page) => page.getByTestId('stage-thumbnail-live')

test.describe('PowerPoint layout', () => {
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  test('no slide stays marked live once the song has run past its last slide, nor while the projection is hidden', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 3)
    try {
      await openInPowerPointLayout(page, song.id)
      const thumbs = thumbnails(page)
      await expect(thumbs).toHaveCount(3, { timeout: 10000 })
      const next = page.getByTestId('stage-next')
      const prev = page.getByTestId('stage-prev')

      await page.getByTestId('stage-present').click()
      await expect(page.getByTestId('stage-hide')).toBeVisible()
      await expect(
        thumbs.nth(0).getByTestId('stage-thumbnail-live'),
      ).toBeVisible()

      await next.click()
      await next.click()
      await expect(
        thumbs.nth(2).getByTestId('stage-thumbnail-live'),
      ).toBeVisible()
      await expect(liveMarkers(page)).toHaveCount(1)

      // Going back while it runs moves the mark with it.
      await prev.click()
      await expect(
        thumbs.nth(1).getByTestId('stage-thumbnail-live'),
      ).toBeVisible()
      await next.click()
      await expect(
        thumbs.nth(2).getByTestId('stage-thumbnail-live'),
      ).toBeVisible()

      // Past the last slide the song is over: nothing marked live, and the
      // stage is back on the first slide rather than holding the last one.
      await next.click()
      await expect(page.getByTestId('stage-hide')).toHaveCount(0)
      await expect(liveMarkers(page)).toHaveCount(0)
      await expect(thumbs.nth(0)).toHaveAttribute('aria-current', 'true')
      await expect(thumbs.nth(2)).toHaveAttribute('aria-current', 'false')

      // Presenting again marks the slides again.
      await page.getByTestId('stage-present').click()
      await expect(
        thumbs.nth(0).getByTestId('stage-thumbnail-live'),
      ).toBeVisible()
      await thumbs.nth(2).hover()
      await thumbs.nth(2).getByTestId('thumb-project').click()
      await expect(
        thumbs.nth(2).getByTestId('stage-thumbnail-live'),
      ).toBeVisible()
      await expect(liveMarkers(page)).toHaveCount(1)

      // A hidden projection marks no slide live: the projection window's
      // Escape blanks the screens but keeps the song.
      await request.post('/api/presentation/clear')
      await expect(liveMarkers(page)).toHaveCount(0)
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })
})
