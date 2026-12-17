import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Esc on a song hides the projection but keeps the operator on the slide that
 * was live, so showing again resumes there instead of from the first slide.
 * In preview mode a click stages a slide, the Afișează button projects it.
 * And the song list opens the song the operator clicks, never the live one.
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

test.afterEach(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary')
  for (const id of createdSongIds.splice(0)) {
    await request.delete(`/api/songs/${id}`)
  }
})

test('a song presented from its page: Esc keeps its slide, preview stages, the list opens the clicked one', async ({
  page,
  request,
}) => {
  await test.step('classic layout: showing again resumes on the slide that was live', async () => {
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

  await test.step('PowerPoint layout: Esc on the last slide keeps the stage on it', async () => {
    const song = await createSong(request, 'Stage', 3)
    // The layout is a per-device choice, put back for the steps after.
    await page.evaluate(() =>
      window.localStorage.setItem('song-editor-layout', 'powerpoint'),
    )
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
    await page.evaluate(() =>
      window.localStorage.removeItem('song-editor-layout'),
    )
    await request.post('/api/presentation/clear-temporary')
  })

  await test.step('preview mode stages a slide, projects it, and keeps it staged when hidden', async () => {
    const song = await createSong(request, 'Preview', 2)
    await page.goto(`/songs/${song.id}`)
    const live = page.getByTestId('song-mode-live')
    const preview = page.getByTestId('song-mode-preview')
    const slide0 = page.getByTestId('song-slide-0')
    const slide1 = page.getByTestId('song-slide-1')
    await expect(slide0).toBeVisible({ timeout: 15000 })
    if ((await preview.getAttribute('aria-checked')) === 'true') {
      await live.click()
    }
    await expect(live).toHaveAttribute('aria-checked', 'true')

    // Enabling Preview stages a slide without projecting it.
    await preview.click()
    await expect(preview).toHaveAttribute('aria-checked', 'true')
    await expect(slide0).toHaveClass(/bg-selected/)
    const projectBtn = page.getByTestId('song-project-staged')
    await projectBtn.click()
    await expect(slide0).toHaveClass(/ring-live/)

    // While this song is live, a click on another verse projects it.
    await slide1.click()
    await expect(slide1).toHaveClass(/ring-live/)
    await expect(slide0).not.toHaveClass(/ring-live/)

    // Hidden, the last live slide stays staged, ready to project again.
    await page
      .getByTestId('song-control-panel')
      .getByRole('button', { name: /^(ascunde|hide)/i })
      .click()
    await expect(slide1).toHaveClass(/bg-selected/)
    await expect(projectBtn).toBeVisible()
    await live.click()
    await expect(live).toHaveAttribute('aria-checked', 'true')
  })

  await test.step('a song going live after the list opened does not pull it away', async () => {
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
