import { expect, test } from '@playwright/test'

/**
 * On the song page's PowerPoint stage, Next or Prev pressed while Present is
 * still on its way waits for it and drives the show it starts. Before, that
 * press saw nothing live yet and only browsed the canvas, so the show ended a
 * slide short of where the operator stepped.
 */

let songId: number | undefined

test.afterEach(async ({ page, request }) => {
  await request.post('/api/presentation/clear-temporary')
  if (songId) await request.delete(`/api/songs/${songId}`)
  await page.evaluate(() => localStorage.removeItem('song-editor-layout'))
})

test('Next pressed while Present is on its way moves the live slide', async ({
  page,
  request,
}) => {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Stage Next While Presenting ${Date.now()}`,
      slides: [1, 2, 3].map((n) => ({
        content: `Early slide ${n}`,
        sortOrder: n - 1,
      })),
    },
  })
  expect(response.status()).toBe(201)
  songId = ((await response.json()).data as { id: number }).id

  await page.goto('/songs')
  await page.evaluate(() =>
    localStorage.setItem('song-editor-layout', 'powerpoint'),
  )
  await page.goto(`/songs/${songId}`)
  const thumbs = page.getByTestId('stage-thumbnail')
  await expect(thumbs).toHaveCount(3, { timeout: 15000 })

  // Present's answer held back, as on a busy PC: both Next presses land
  // while it is still on its way.
  await page.route('**/api/presentation/temporary-song', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.continue()
  })
  await page.getByTestId('stage-present').click()
  await page.getByTestId('stage-next').click()
  await page.getByTestId('stage-next').click()

  await expect
    .poll(async () => {
      const state = await request.get('/api/presentation/state')
      const { data } = await state.json()
      return data.temporaryContent?.data?.currentSlideIndex ?? null
    })
    .toBe(2)
  await expect(thumbs.nth(2).getByTestId('stage-thumbnail-live')).toBeVisible()
})
