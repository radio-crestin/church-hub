import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Esc on a song hides the projection but keeps the operator on the slide that
 * was live, so showing again resumes there instead of from the first slide. And
 * the song list opens the song the operator clicks, never the live one instead.
 */

const createdSongIds: number[] = []

async function createSong(
  request: APIRequestContext,
  name: string,
  slideCount: number,
) {
  const title = `E2E Hide Open ${name} ${Date.now()}`
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: Array.from({ length: slideCount }, (_, i) => ({
        content: `${name} slide ${i + 1}`,
        sortOrder: i,
      })),
    },
  })
  expect(response.status()).toBe(201)
  const { id } = (await response.json()).data as { id: number }
  createdSongIds.push(id)
  return { id, title }
}

async function presentation(request: APIRequestContext) {
  const response = await request.get('/api/presentation/state')
  const { data } = await response.json()
  return {
    isHidden: data.isHidden as boolean,
    slideIndex: (data.temporaryContent?.data?.currentSlideIndex ?? null) as
      | number
      | null,
  }
}

const present = (request: APIRequestContext, songId: number, slideIndex = 0) =>
  request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex },
  })

const listRow = (page: Page, title: string) =>
  page.locator('h3', { hasText: title }).first()

test.describe('Esc on a song keeps its slide', () => {
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    for (const id of createdSongIds.splice(0)) {
      await request.delete(`/api/songs/${id}`)
    }
  })

  test('classic layout: showing again resumes on the slide that was live', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 'Classic', 4)
    await page.goto(`/songs/${song.id}`)
    await expect(page.getByTestId('song-slide-0')).toBeVisible({
      timeout: 15000,
    })

    await present(request, song.id, 2)
    await expect(page.getByTestId('song-slide-2')).toHaveAttribute(
      'aria-current',
      'true',
    )

    await page.keyboard.press('Escape')
    await expect
      .poll(() => presentation(request))
      .toEqual({ isHidden: true, slideIndex: null })
    // The page stays on the slide that was live, now only selected.
    const third = page.getByTestId('song-slide-2')
    await expect(third).not.toHaveAttribute('aria-current', 'true')
    await expect(third).toHaveClass(/bg-selected/)

    await page.keyboard.press('Enter')
    await expect
      .poll(() => presentation(request))
      .toEqual({ isHidden: false, slideIndex: 2 })
  })

  test('PowerPoint layout: Esc on the last slide keeps the stage on it', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 'Stage', 3)
    await page.addInitScript(() => {
      window.localStorage.setItem('song-editor-layout', 'powerpoint')
    })
    await page.goto(`/songs/${song.id}`)
    const thumbs = page.getByTestId('stage-thumbnail')
    await expect(thumbs).toHaveCount(3, { timeout: 15000 })

    await page.getByTestId('stage-present').click()
    await page.getByTestId('stage-next').click()
    await page.getByTestId('stage-next').click()
    await expect(
      thumbs.nth(2).getByTestId('stage-thumbnail-live'),
    ).toBeVisible()

    await page.keyboard.press('Escape')
    await expect
      .poll(async () => (await presentation(request)).isHidden)
      .toBe(true)
    await expect(page.getByTestId('stage-thumbnail-live')).toHaveCount(0)
    await expect(thumbs.nth(2)).toHaveAttribute('aria-current', 'true')
    await expect(thumbs.nth(0)).toHaveAttribute('aria-current', 'false')
  })
})

test.describe('The song list opens the clicked song', () => {
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    for (const id of createdSongIds.splice(0)) {
      await request.delete(`/api/songs/${id}`)
    }
  })

  test('a song going live after the list opened does not pull it away', async ({
    page,
    request,
  }) => {
    const live = await createSong(request, 'Live', 2)
    const clicked = await createSong(request, 'Clicked', 2)

    await page.goto(`/songs?q=${encodeURIComponent(clicked.title)}`)
    await expect(listRow(page, clicked.title)).toBeVisible({ timeout: 15000 })

    await present(request, live.id)
    await expect
      .poll(async () => (await presentation(request)).slideIndex)
      .toBe(0)

    await listRow(page, clicked.title).click()
    await expect(page.getByText('Clicked slide 1').first()).toBeVisible({
      timeout: 10000,
    })
    await expect(page).toHaveURL(new RegExp(`/songs/${clicked.id}(\\?|$)`))
  })
})
