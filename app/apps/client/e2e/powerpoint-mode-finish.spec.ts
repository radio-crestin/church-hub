import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The song page in the PowerPoint layout ("Aspect PowerPoint"): what the
 * filmstrip marks once a song has run to its end, Prev/Next at the ends of the
 * song, the Present button's place, the autosave's state and the filmstrip's
 * own wording.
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

  test('no slide stays marked live once the song has run past its last slide', async ({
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
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('a hidden projection marks no slide live', async ({ page, request }) => {
    const song = await createSong(request, 3)
    try {
      await openInPowerPointLayout(page, song.id)
      await expect(thumbnails(page)).toHaveCount(3, { timeout: 10000 })
      await page.getByTestId('stage-present').click()
      await expect(liveMarkers(page)).toHaveCount(1)

      // The projection window's Escape blanks the screens but keeps the song.
      await request.post('/api/presentation/clear')
      await expect(liveMarkers(page)).toHaveCount(0)
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('Prev and Next stop at the ends of the song when nothing is projected', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 4)
    try {
      await openInPowerPointLayout(page, song.id)
      const thumbs = thumbnails(page)
      await expect(thumbs).toHaveCount(4, { timeout: 10000 })
      const next = page.getByTestId('stage-next')
      const prev = page.getByTestId('stage-prev')

      await expect(prev).toBeDisabled()
      await expect(next).toBeEnabled()

      await thumbs.nth(3).click()
      await expect(page.getByText('4 / 4')).toBeVisible()
      await expect(next).toBeDisabled()
      await expect(prev).toBeEnabled()

      await prev.click()
      await expect(page.getByText('3 / 4')).toBeVisible()
      await expect(thumbs.nth(2)).toHaveAttribute('aria-current', 'true')
      await expect(next).toBeEnabled()

      await thumbs.nth(0).click()
      await expect(page.getByText('1 / 4')).toBeVisible()
      await expect(prev).toBeDisabled()
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('the Present button lines up with the slide at any window width', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 2)
    try {
      for (const viewport of [
        { width: 1440, height: 900 },
        { width: 1920, height: 820 },
        { width: 1100, height: 1000 },
      ]) {
        await page.setViewportSize(viewport)
        await openInPowerPointLayout(page, song.id)
        const present = page.getByTestId('stage-present')
        const slide = page.getByTestId('slide-canvas-box')
        await expect(present).toBeVisible({ timeout: 10000 })
        await expect
          .poll(async () => {
            const [button, box] = await Promise.all([
              present.boundingBox(),
              slide.boundingBox(),
            ])
            if (!button || !box) return Number.POSITIVE_INFINITY
            return Math.abs(button.x + button.width - (box.x + box.width))
          })
          .toBeLessThanOrEqual(1)
      }
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('the filmstrip says "Adaugă slide" and the autosave shows no permanent "Salvat"', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 2)
    try {
      await openInPowerPointLayout(page, song.id)
      await expect(page.getByTestId('stage-add-slide')).toHaveText(
        'Adaugă slide',
        {
          timeout: 10000,
        },
      )

      const stage = page.locator('[data-editing]')
      await stage.click()
      await page.getByTestId('slide-canvas-editable').click()
      await page.keyboard.type(' edited')
      await expect
        .poll(async () => {
          const res = await request.get(`/api/songs/${song.id}`)
          const { data } = await res.json()
          return data.slides[0].content as string
        })
        .toContain('edited')

      await expect(page.getByText('Salvat', { exact: true })).toHaveCount(0)
      await expect(page.getByTestId('stage-save-failed')).toHaveCount(0)
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('a failed autosave says so and retries on request', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, 2)
    try {
      await openInPowerPointLayout(page, song.id)
      await expect(thumbnails(page)).toHaveCount(2, { timeout: 10000 })

      let failSaves = true
      await page.route('**/api/songs', async (route) => {
        if (route.request().method() === 'POST' && failSaves) {
          await route.fulfill({
            status: 500,
            json: { error: 'Database is locked' },
          })
          return
        }
        await route.fallback()
      })

      await page.locator('[data-editing]').click()
      await page.getByTestId('slide-canvas-editable').click()
      await page.keyboard.type(' retried')

      const failed = page.getByTestId('stage-save-failed')
      await expect(failed).toBeVisible({ timeout: 10000 })
      await expect(failed).toContainText('Nu s-au putut salva modificările')

      failSaves = false
      await page.getByTestId('stage-save-retry').click()
      await expect(failed).toHaveCount(0)
      await expect
        .poll(async () => {
          const res = await request.get(`/api/songs/${song.id}`)
          const { data } = await res.json()
          return data.slides[0].content as string
        })
        .toContain('retried')
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })
})
