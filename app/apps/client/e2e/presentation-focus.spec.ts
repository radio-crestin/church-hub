import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * After "Present" the keyboard has to keep working without a click: the slide
 * that is live takes focus in the control window (the projection window's
 * own keys: projection-window-keyboard.spec), and while a slide is being
 * edited the arrows stay in its text.
 */

async function createSong(request: APIRequestContext, title: string) {
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: [
        { content: 'First slide', sortOrder: 0 },
        { content: 'Second slide', sortOrder: 1 },
        { content: 'Third slide', sortOrder: 2 },
      ],
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number }
}

async function liveSlideIndex(
  request: APIRequestContext,
): Promise<number | null> {
  const response = await request.get('/api/presentation/state')
  const { data } = await response.json()
  return data.temporaryContent?.type === 'song'
    ? (data.temporaryContent.data.currentSlideIndex as number)
    : null
}

test.describe('Keyboard stays live after presenting', () => {
  test('PowerPoint layout: Present focuses the live thumbnail; projecting a slide does too; while a slide is being edited the arrows stay in the text', async ({
    page,
    request,
  }) => {
    const song = await createSong(request, `E2E Focus Stage ${Date.now()}`)
    try {
      await page.addInitScript(() => {
        window.localStorage.setItem('song-editor-layout', 'powerpoint')
      })
      await page.goto(`/songs/${song.id}`)
      await page.waitForLoadState('networkidle')
      const thumbs = page.getByTestId('stage-thumbnail')
      await expect(thumbs).toHaveCount(3, { timeout: 10000 })

      await page.getByTestId('stage-present').click()
      await expect(page.getByTestId('stage-hide')).toBeVisible({
        timeout: 10000,
      })
      // The button that was clicked no longer holds the keyboard — the live
      // slide's thumbnail does.
      await expect(thumbs.nth(0)).toBeFocused()

      await page.keyboard.press('ArrowRight')
      await expect.poll(() => liveSlideIndex(request)).toBe(1)
      await expect(thumbs.nth(1)).toBeFocused()

      // Projecting a slide with its own button (not "Present") hands the
      // keyboard over as well.
      await page.getByTestId('stage-hide').click()
      await expect.poll(() => liveSlideIndex(request)).toBeNull()
      const project = page.getByTestId('thumb-project').nth(2)
      await project.click()
      await expect.poll(() => liveSlideIndex(request)).toBe(2)
      await expect(page.getByTestId('stage-thumbnail')).toHaveCount(3)
      await expect(
        page.locator('[data-testid="stage-thumbnail"]:focus'),
      ).toHaveCount(1)

      // Click the stage to start editing. From here the arrows belong to the
      // caret: an operator moving through the words they are correcting must
      // not be changing what the congregation is looking at.
      await page.locator('[data-editing]').click()
      await expect(page.getByTestId('slide-style-toolbar')).toBeVisible()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowDown')
      // The slide may not move: longer than a move takes.
      await page.waitForTimeout(500)
      expect(await liveSlideIndex(request)).toBe(2)
    } finally {
      await request.post('/api/presentation/clear-temporary').catch(() => {})
      await request.delete(`/api/songs/${song.id}`).catch(() => {})
    }
  })
})
