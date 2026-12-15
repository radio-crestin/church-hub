import { expect, test } from '@playwright/test'

/**
 * Writing a new song in the slides editor (QA of the presenting flows): the
 * new song has no slide yet, and a click on its empty stage makes the first
 * one with the caret in it; "Add slide" opens the next one ready to type, so
 * the lyrics never go nowhere.
 */

test.use({ viewport: { width: 1440, height: 900 } })

test('a new song is typed slide by slide without hunting for the text', async ({
  page,
  request,
}) => {
  const title = `E2E Typed song ${Date.now()}`
  await page.goto('/songs/new')
  await page.getByTestId('song-editor-mode-slides').click()
  await page.getByPlaceholder(/^(Titlul cântării|Song title)$/).fill(title)

  await page.getByTestId('slide-canvas-box').click()
  await expect(page.getByTestId('slide-canvas-editable')).toBeFocused()
  await page.keyboard.type('First verse')

  await page.getByTestId('stage-add-slide').click()
  await expect(page.getByTestId('slide-canvas-editable')).toBeFocused()
  await page.keyboard.type('Second verse')

  await page.getByTestId('song-editor-save').click()
  await expect(page).toHaveURL(/\/songs\/\d+/)
  const songId = Number(page.url().match(/\/songs\/(\d+)/)?.[1])
  try {
    const res = await request.get(`/api/songs/${songId}`)
    const slides = (await res.json()).data.slides as { content: string }[]
    expect(slides.map((slide) => slide.content)).toEqual([
      expect.stringContaining('First verse'),
      expect.stringContaining('Second verse'),
    ])
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})
